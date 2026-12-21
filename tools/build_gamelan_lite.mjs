// Gamelan ringan untuk Dance Arena mode Smooth (low spec): assets/arena/gamelan.glb → assets/arena/gamelan-lite.glb.
// Asli: ±200 rb segitiga dalam 81 material bertekstur (81 draw call). Versi ringan: tekstur diganti warna
// per vertex, geometri disederhanakan (meshoptimizer), lalu semua mesh digabung menjadi satu draw call.
//
// Pakai (dependensi tidak ada di repo):
//   mkdir /tmp/gt && cd /tmp/gt && npm init -y && npm i @gltf-transform/cli@4
//   cp <repo>/tools/build_gamelan_lite.mjs . && node build_gamelan_lite.mjs <repo>/assets/arena/gamelan.glb <repo>/assets/arena/gamelan-lite.glb
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, flatten, join, meshopt, prune, simplify, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

// sloppy = sisa segitiga (0–1) setelah penyederhanaan tanpa topologi (simplifySloppy); cocok untuk properti yang dilihat dari jauh
const [src, out, ratio = '0.12', error = '0.01', sloppy = '0.25'] = process.argv.slice(2);
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(src);
const toLinear = (c) => Math.pow(c / 255, 2.2);
// Warna per vertex: contoh tekstur (diperkecil 64 px = rata-rata lokal) di UV tiap vertex × baseColorFactor.
// Setelah itu semua material identik (putih, tanpa tekstur) sehingga bisa digabung menjadi satu draw call.
const decoded = new Map();
async function texels(tex) {
  if (!decoded.has(tex)) decoded.set(tex, sharp(Buffer.from(tex.getImage())).resize(64, 64, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true }));
  return decoded.get(tex);
}
const white = doc.createMaterial('gamelan-lite').setBaseColorFactor([1, 1, 1, 1]).setMetallicFactor(0).setRoughnessFactor(0.75);
for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
  const mat = prim.getMaterial(), pos = prim.getAttribute('POSITION'), n = pos.getCount();
  const f = mat ? mat.getBaseColorFactor() : [1, 1, 1, 1], tex = mat && mat.getBaseColorTexture();
  const uv = tex && prim.getAttribute(`TEXCOORD_${mat.getBaseColorTextureInfo().getTexCoord()}`);
  const img = tex && tex.getImage() && uv ? await texels(tex) : null;
  // sampel di titik tengah tiap segitiga, dirata-rata ke ketiga vertex-nya (sudut panel sering jatuh di tepi tekstur)
  const col = new Float32Array(n * 3), cnt = new Float32Array(n), e = [], idx = prim.getIndices();
  const tri = idx ? idx.getCount() / 3 : n / 3, at = (k) => (idx ? idx.getScalar(k) : k);
  for (let t = 0; t < tri; t++) {
    const v = [at(3 * t), at(3 * t + 1), at(3 * t + 2)];
    let r = 1, g = 1, b = 1;
    if (img) {
      let u = 0, w = 0;
      for (const k of v) { uv.getElement(k, e); u += e[0] / 3; w += e[1] / 3; }
      const W = img.info.width, H = img.info.height;
      const x = ((Math.floor((u - Math.floor(u)) * W) % W) + W) % W, y = ((Math.floor((w - Math.floor(w)) * H) % H) + H) % H;
      const o = (y * W + x) * 3; r = toLinear(img.data[o]); g = toLinear(img.data[o + 1]); b = toLinear(img.data[o + 2]);
    }
    for (const k of v) { col[3 * k] += r * f[0]; col[3 * k + 1] += g * f[1]; col[3 * k + 2] += b * f[2]; cnt[k]++; }
  }
  for (let i = 0; i < n; i++) if (cnt[i]) for (let c = 0; c < 3; c++) col[3 * i + c] /= cnt[i];
  if (mat && mat.getDoubleSided()) white.setDoubleSided(true);
  prim.setAttribute('COLOR_0', doc.createAccessor().setType('VEC3').setArray(col).setBuffer(pos.getBuffer()));
  prim.setMaterial(white);
}
for (const p of doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives())) for (const s of p.listSemantics()) if (s.startsWith('TEXCOORD')) p.setAttribute(s, null);
await doc.transform(
  prune({ keepAttributes: false }), dedup(), weld(),
  simplify({ simplifier: MeshoptSimplifier, ratio: +ratio, error: +error }),
  flatten(), join(), dedup(), prune(),
);
// penyederhanaan biasa tertahan sambungan normal/warna; sloppy mengabaikan topologi
for (const prim of doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives())) {
  const ia = prim.getIndices(), pa = prim.getAttribute('POSITION');
  if (!ia || +sloppy >= 1) continue;
  const idx = Uint32Array.from(ia.getArray()), target = Math.floor(idx.length * +sloppy / 3) * 3;
  const [res] = MeshoptSimplifier.simplifySloppy(idx, Float32Array.from(pa.getArray()), 3, null, target, 0.02);
  ia.setArray(new Uint32Array(res));
}
await doc.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
for (const ext of doc.getRoot().listExtensionsUsed()) if (!['EXT_meshopt_compression', 'KHR_mesh_quantization'].includes(ext.extensionName)) ext.dispose();
await io.write(out, doc);
const root = doc.getRoot();
let tris = 0, prims = 0;
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) { prims++; tris += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3; }
console.log(`${out}: ${Math.round(tris)} segitiga, ${prims} primitive, ${root.listMaterials().length} material`);
