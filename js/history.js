/* NaraMotion · ringkasan sejarah tari (bahasa Inggris, revisi 18 Des 2026). Disusun dari sumber umum (ensiklopedia
   tari Indonesia, katalog Warisan Budaya Takbenda Kemendikbud, UNESCO ICH "Saman dance" 2011, indonesia.travel,
   Wikipedia). Perlu diverifikasi guru/maestro tari (pendamping ISI Surakarta) sebelum dipakai sebagai bahan ajar resmi.
   Isi dipangkas ke tari yang tampil di beranda: Gambyong (tari khas Solo), tiga tari uji bersama Ekosdance
   (Pendet, Saman, Piring), dan gerak dasar Bali (bahan Kamera AI). Versi Indonesia lengkap ada di riwayat Git. */
window.NaraHistory = [
  {
    id: 'gambyong', name: 'Gambyong', region: 'Surakarta (Solo), Central Java', type: 'Female dance · welcoming',
    lead: 'Solo’s signature dance, supple and graceful. It grew from a folk dance into a refined dance of the Mangkunegaran palace.',
    sections: [
      ['Origins', 'Gambyong comes from tlèdhèk, a folk dance performed by travelling dancers. The name is often linked to a famous 19th-century tlèdhèk dancer in Surakarta called Gambyong.'],
      ['Refined at Mangkunegaran', 'At the Mangkunegaran palace the movements were reworked into a refined, orderly dance. The best-known version, Gambyong Pareanom, was arranged by Nyi Bei Mintoraras around 1950.'],
      ['Movement', 'Ukel hand rotations, sampur scarf flicks, a head that follows the hands, and steps in the low mendhak stance, guided by the ciblon drum.'],
    ],
  },
  {
    id: 'pendet', name: 'Pendet', region: 'Bali', type: 'Female dance · welcoming',
    lead: 'From a temple offering dance to a cheerful welcoming dance.',
    sections: [
      ['Origins', 'Pendet began as a temple dance to welcome the gods. Dancers carry a bowl of flowers and scatter the petals.'],
      ['A welcoming dance', 'In the 1950s Balinese artists, including I Wayan Rindi, reshaped Pendet into a welcoming dance that can be performed outside ceremonies.'],
      ['Movement', 'The agem stance, sharp seledet eye glances, ngegol hip sways and fast finger vibrations, accompanied by Balinese gamelan.'],
    ],
  },
  {
    id: 'saman', name: 'Saman', region: 'Gayo Lues, Aceh', type: 'Group dance · sung verse',
    lead: 'A seated dance of the Gayo people: fast, perfectly synchronised, and sung without instruments.',
    sections: [
      ['Origins', 'Saman comes from the Gayo people of Aceh. Oral tradition links it to Sheikh Saman, a cleric who filled a folk dance with verses of praise, so it also became a way to teach religion.'],
      ['World recognition', 'On 24 November 2011 UNESCO inscribed Saman on the List of Intangible Cultural Heritage in Need of Urgent Safeguarding.'],
      ['Movement', 'Dancers kneel close together in a row. Hand claps, chest slaps and head and body moves happen in unison, from slow to very fast, led by one dancer in the middle.'],
      ['Sound', 'No instruments: the music comes from the claps and the verses sung together in the Gayo language.'],
    ],
  },
  {
    id: 'piring', name: 'Piring', region: 'Minangkabau, West Sumatra', type: 'Group dance · harvest thanksgiving',
    lead: 'The Minangkabau plate dance: a plate on each palm, swung fast without falling.',
    sections: [
      ['Origins', 'A traditional Minangkabau dance that tradition traces to Solok, West Sumatra. It was once a thanksgiving ritual for the harvest.'],
      ['Development', 'After Islam reached Minangkabau, the dance left its offering role and became a performance for customary events, weddings and welcoming guests.'],
      ['Movement', 'Plates swing with the rhythm, with many elements of silek (Minangkabau martial arts) and gestures of farm work such as sowing and winnowing rice.'],
      ['Music & costume', 'Talempong and saluang, starting slow and getting faster. Bright costumes, usually red and gold, with a headdress.'],
    ],
  },
  {
    id: 'bali-dasar', name: 'Balinese basic moves', region: 'Bali · female and male styles', type: 'AI Camera training data',
    lead: 'Twenty-four basic moves used to train the NaraMotion AI Camera.',
    sections: [
      ['Female style (13)', 'Agem Kanan, Agem Kiri, Ulap-Ulap, Ngegol, Seledet, Nyalud, Nyeregseg, Ngelung, Ngeseh, Tapak Sirangpada, Ngeed, Ngelo and Ngumbang.'],
      ['Male style (11)', 'Agem Kanan, Agem Kiri, Gandang-Gandang, Malpal, Nayog, Nepuk Kampuh, Oyod, Piles, Seledet, Tapak Sirang Pada and Ulap-Ulap.'],
      ['What they mean', 'Agem is the basic body and arm stance. Seledet is a sideways eye movement. Ngegol is a hip sway. Ulap-ulap is a hand in front of the forehead, as if looking into the distance.'],
      ['Data source', 'Video Dataset of Woman / Male Basic Balinese Dance Movement (Hendrawan et al., Mendeley Data, CC BY 4.0): 1,740 female and 828 male videos.'],
    ],
  },
];
