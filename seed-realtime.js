// seed-realtime.js
// Run from project root: node seed-realtime.js
// Seeds offered-places node in Firebase Realtime Database

const admin = require('firebase-admin');
const serviceAccount = require('./service-account-key.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: 'https://ioniccourse2023-default-rtdb.firebaseio.com'
});

const db = admin.database();

// Dates relative to today
const today = new Date();
const d = (daysOffset) => {
  const date = new Date(today);
  date.setDate(date.getDate() + daysOffset);
  return date.toISOString();
};

const places = {
  // ── MAPUTO ──────────────────────────────────────────────────────────────
  'maputo-polana': {
    title: 'Polana Serena Hotel',
    description: 'Hotel de luxo com vista para a Baía de Maputo. Piscina, spa e restaurante de classe mundial. Ideal para viajantes de negócios e turistas exigentes.',
    imageUrl: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800&q=80',
    price: 280,
    availableFrom: d(0),
    availableTo: d(120),
    userId: 'seed-user-1',
    location: {
      lat: -25.9553, lng: 32.5892,
      address: 'Avenida Julius Nyerere, Maputo'
    }
  },
  'maputo-vip': {
    title: 'Hotel VIP Grand Maputo',
    description: 'Hotel de negócios no centro de Maputo. Quartos modernos, sala de conferências e restaurante internacional. A 5 minutos da Baixa.',
    imageUrl: 'https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?w=800&q=80',
    price: 120,
    availableFrom: d(0),
    availableTo: d(90),
    userId: 'seed-user-1',
    location: {
      lat: -25.9622, lng: 32.5731,
      address: 'Avenida 25 de Setembro, Maputo'
    }
  },
  'maputo-radisson': {
    title: 'Radisson Blu Maputo',
    description: 'Hotel moderno com piscina infinita, spa e vista panorâmica da cidade. Restaurante com culinária moçambicana e internacional.',
    imageUrl: 'https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=800&q=80',
    price: 195,
    availableFrom: d(2),
    availableTo: d(180),
    userId: 'seed-user-1',
    location: {
      lat: -25.9689, lng: 32.5944,
      address: 'Avenida Julius Nyerere 1231, Maputo'
    }
  },
  'maputo-palmeiras': {
    title: 'Residencial Palmeiras',
    description: 'Guesthouse aconchegante no bairro de Sommerchield. Quartos com ar condicionado, jardim tropical e pequeno-almoço incluído.',
    imageUrl: 'https://images.unsplash.com/photo-1571003123894-1f0594d2b5d9?w=800&q=80',
    price: 65,
    availableFrom: d(0),
    availableTo: d(60),
    userId: 'seed-user-2',
    location: {
      lat: -25.9551, lng: 32.5812,
      address: 'Rua das Palmeiras, Sommerchield, Maputo'
    }
  },

  // ── BEIRA ────────────────────────────────────────────────────────────────
  'beira-tivoli': {
    title: 'Hotel Tivoli Beira',
    description: 'O melhor hotel de Beira, localizado junto ao porto. Quartos com vista para o Oceano Índico, piscina e restaurante de marisco.',
    imageUrl: 'https://images.unsplash.com/photo-1564501049412-61c2a3083791?w=800&q=80',
    price: 145,
    availableFrom: d(0),
    availableTo: d(150),
    userId: 'seed-user-1',
    location: {
      lat: -19.8437, lng: 34.8389,
      address: 'Rua Major Serpa Pinto, Beira'
    }
  },
  'beira-moderna': {
    title: 'Pensão Moderna Beira',
    description: 'Alojamento económico no centro de Beira. Quartos limpos com ventilador, Wi-Fi e pequeno-almoço incluído.',
    imageUrl: 'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=800&q=80',
    price: 45,
    availableFrom: d(0),
    availableTo: d(90),
    userId: 'seed-user-2',
    location: {
      lat: -19.8207, lng: 34.8437,
      address: 'Avenida Armando Tivane, Beira'
    }
  },

  // ── NACALA ───────────────────────────────────────────────────────────────
  'nacala-bay': {
    title: 'Nacala Bay Lodge',
    description: 'Lodge exclusiva com acesso directo à baía de Nacala. Mergulho, snorkeling e excursões de barco disponíveis. Culinária local de excelência.',
    imageUrl: 'https://images.unsplash.com/photo-1602002418082-a4443e081dd1?w=800&q=80',
    price: 175,
    availableFrom: d(0),
    availableTo: d(200),
    userId: 'seed-user-1',
    location: {
      lat: -14.5480, lng: 40.6724,
      address: 'Praia de Nacala, Nacala Porto'
    }
  },
  'nacala-porto': {
    title: 'Hotel Porto Nacala',
    description: 'Hotel de negócios próximo do Porto de Nacala. Quartos confortáveis, sala de reuniões e restaurante com vista para o porto.',
    imageUrl: 'https://images.unsplash.com/photo-1455587734955-081b22074882?w=800&q=80',
    price: 95,
    availableFrom: d(0),
    availableTo: d(120),
    userId: 'seed-user-2',
    location: {
      lat: -14.5412, lng: 40.6691,
      address: 'Avenida do Porto, Nacala'
    }
  },

  // ── INHAMBANE ────────────────────────────────────────────────────────────
  'inhambane-tofo': {
    title: 'Tofo Beach Retreat',
    description: 'Resort de praia em Tofo, a capital do mergulho de Moçambique. Bangalôs com vista para o mar, piscina e escola de mergulho certificada.',
    imageUrl: 'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=800&q=80',
    price: 220,
    availableFrom: d(0),
    availableTo: d(365),
    userId: 'seed-user-1',
    location: {
      lat: -23.8591, lng: 35.5477,
      address: 'Praia do Tofo, Inhambane'
    }
  },
  'inhambane-baia': {
    title: 'Casa Baia Inhambane',
    description: 'Casa de hóspedes na baía histórica de Inhambane. Arquitectura colonial portuguesa restaurada, jardim de coqueiros e acesso à baía.',
    imageUrl: 'https://images.unsplash.com/photo-1499793983690-e29da59ef1c2?w=800&q=80',
    price: 85,
    availableFrom: d(0),
    availableTo: d(180),
    userId: 'seed-user-2',
    location: {
      lat: -23.8652, lng: 35.3836,
      address: 'Avenida da Independência, Inhambane'
    }
  },

  // ── VILANKULO ────────────────────────────────────────────────────────────
  'vilankulo-archipelago': {
    title: 'Archipelago Resort Vilankulo',
    description: 'Resort de luxo com acesso ao Arquipélago de Bazaruto. Mergulho com tubarões-baleia, dhows tradicionais e praias intocadas.',
    imageUrl: 'https://images.unsplash.com/photo-1537953773345-d172ccf13cf1?w=800&q=80',
    price: 350,
    availableFrom: d(0),
    availableTo: d(300),
    userId: 'seed-user-1',
    location: {
      lat: -22.0171, lng: 35.3122,
      address: 'Praia de Vilankulo, Vilankulo'
    }
  }
};

async function seed() {
  console.log(`\n🌍 Seeding ${Object.keys(places).length} Mozambican places to Realtime Database...\n`);

  try {
    // Write all places at once under offered-places node
    await db.ref('offered-places').update(places);

    console.log('Places added:');
    Object.entries(places).forEach(([key, place]) => {
      console.log(`  ✓ ${place.title} — $${place.price}/night`);
      console.log(`    Available: ${place.availableFrom.split('T')[0]} → ${place.availableTo.split('T')[0]}`);
    });

    console.log(`\n✅ ${Object.keys(places).length} places seeded successfully!\n`);
    console.log('Node: offered-places');
    console.log('Database: ioniccourse2023-default-rtdb.firebaseio.com\n');
    console.log('Open your app → Bookable Places tab → pick any dates in the next 3 months → places appear! 🎉\n');

  } catch (err) {
    console.error('❌ Seed failed:', err.message);
  }

  process.exit(0);
}

seed();
