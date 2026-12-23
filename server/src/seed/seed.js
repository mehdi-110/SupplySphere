// Seed script — sample catalogue and demo accounts.
//
// Run: npm run seed  (from the server/ directory)
// Reads MONGODB_URI from .env. The demo passwords come from
// SEED_SUPPLIER_PASSWORD, SEED_BUYER_PASSWORD and SEED_ADMIN_PASSWORD
// in the environment; if the supplier or buyer password is not set,
// the script stops instead of inventing a password, so no real
// password ever lands in the repository. The admin account is seeded
// only when SEED_ADMIN_PASSWORD is set — otherwise it is skipped with
// a warning, so older setups keep working.
//
// Idempotent: it only touches documents it owns. Products are matched
// by name, the demo users by email, so running the seed twice updates
// the same sample rows instead of duplicating them. Nothing else in
// the database is deleted.
//
// The admin password belongs in /opt/supplysphere/.seed-credentials
// on the VPS (chmod 600), next to the supplier and buyer passwords —
// never in the repository, never printed in chat.

require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const Product = require("../models/Product");

const UNSPLASH = (id) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=800&q=80`;

const SAMPLE_PRODUCTS = [
  {
    name: "Mathematics Textbook Grade 5",
    category: "schoolbooks",
    description: "Grade 5 mathematics textbook, single copy per pack.",
    imageUrl: UNSPLASH("photo-1497633762265-9d179a990aa6"),
    packSize: 1,
    pricePerPack: 450,
    stock: 200,
    moq: 10,
  },
  {
    name: "English Workbook Grade 5",
    category: "schoolbooks",
    description: "Grade 5 English workbook, single copy per pack.",
    imageUrl: UNSPLASH("photo-1457369804613-52c61a468e7d"),
    packSize: 1,
    pricePerPack: 380,
    stock: 150,
    moq: 10,
  },
  {
    name: "Exercise Book (Copy) 100 Pages",
    category: "exercise-books",
    description: "Ruled exercise book, 100 pages, pack of 12.",
    imageUrl: UNSPLASH("photo-1517842645767-c639042777db"),
    packSize: 12,
    pricePerPack: 720,
    stock: 500,
    moq: 5,
  },
  {
    name: "Exercise Book (Copy) 200 Pages",
    category: "exercise-books",
    description: "Ruled exercise book, 200 pages, pack of 12.",
    imageUrl: UNSPLASH("photo-1531346878377-a5be20888e57"),
    packSize: 12,
    pricePerPack: 1080,
    stock: 400,
    moq: 5,
  },
  {
    name: "Spiral Notebook A4",
    category: "notebooks",
    description: "Spiral notebook, A4, pack of 6.",
    imageUrl: UNSPLASH("photo-1476275466078-4007374efbbe"),
    packSize: 6,
    pricePerPack: 540,
    stock: 300,
    moq: 5,
  },
  {
    name: "Ballpoint Pen Blue",
    category: "writing-materials",
    description: "Ballpoint pen, blue ink, pack of 50.",
    imageUrl: UNSPLASH("photo-1585336261022-680e295ce3fe"),
    packSize: 50,
    pricePerPack: 650,
    stock: 1000,
    moq: 2,
  },
  {
    name: "Photocopy Paper A4 80gsm",
    category: "paper",
    description: "A4 photocopy paper, 80gsm, ream of 500 sheets.",
    imageUrl: UNSPLASH("photo-1586075010923-2dd4570fb338"),
    packSize: 1,
    pricePerPack: 850,
    stock: 250,
    moq: 10,
  },
  {
    name: "Lever Arch File A4",
    category: "filing",
    description: "Lever arch file, A4, pack of 10.",
    imageUrl: UNSPLASH("photo-1454165804606-c3d57bc86b40"),
    packSize: 10,
    pricePerPack: 1400,
    stock: 120,
    moq: 2,
  },
  {
    name: "Watercolour Paint Set 12",
    category: "art-materials",
    description: "Watercolour paint set, 12 colours, pack of 12.",
    imageUrl: UNSPLASH("photo-1513364776144-60967b0f800f"),
    packSize: 12,
    pricePerPack: 960,
    stock: 80,
    moq: 2,
  },
  {
    name: "Pencil HB",
    category: "writing-materials",
    description: "HB pencil, pack of 12.",
    imageUrl: UNSPLASH("photo-1452860606245-08befc0ff44b"),
    packSize: 12,
    pricePerPack: 180,
    stock: 800,
    moq: 5,
  },
];

async function seed() {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is not set. Copy .env.example to .env first.");
  }
  if (!process.env.SEED_SUPPLIER_PASSWORD) {
    throw new Error(
      "SEED_SUPPLIER_PASSWORD is not set. Set it in the environment, never in a file."
    );
  }
  if (!process.env.SEED_BUYER_PASSWORD) {
    throw new Error(
      "SEED_BUYER_PASSWORD is not set. Set it in the environment, never in a file."
    );
  }
  await mongoose.connect(process.env.MONGODB_URI);

  const supplierHash = await bcrypt.hash(process.env.SEED_SUPPLIER_PASSWORD, 10);
  const supplier = await User.findOneAndUpdate(
    { email: "supplier@supplysphere.local" },
    {
      name: "SupplySphere Supplier",
      businessName: "SupplySphere Wholesale",
      email: "supplier@supplysphere.local",
      passwordHash: supplierHash,
      businessType: "office",
      role: "supplier",
      status: "approved",
    },
    { upsert: true, new: true, runValidators: true }
  );

  // Sample products belong to the demo supplier, so the supplier
  // panel shows its own catalogue on a fresh local install.
  for (const product of SAMPLE_PRODUCTS) {
    await Product.findOneAndUpdate(
      { name: product.name },
      { ...product, supplier: supplier._id },
      { upsert: true, new: true, runValidators: true }
    );
  }

  const buyerHash = await bcrypt.hash(process.env.SEED_BUYER_PASSWORD, 10);
  await User.findOneAndUpdate(
    { email: "buyer@supplysphere.local" },
    {
      name: "Demo School",
      businessName: "Demo Public School",
      email: "buyer@supplysphere.local",
      passwordHash: buyerHash,
      businessType: "school",
      role: "buyer",
      status: "approved",
    },
    { upsert: true, new: true, runValidators: true }
  );

  // The admin account approves new suppliers (and buyers) from the
  // admin panel (/admin). Only seeded when SEED_ADMIN_PASSWORD is
  // set; older setups without it keep working.
  if (process.env.SEED_ADMIN_PASSWORD) {
    const adminHash = await bcrypt.hash(process.env.SEED_ADMIN_PASSWORD, 10);
    await User.findOneAndUpdate(
      { email: "admin@supplysphere.local" },
      {
        name: "SupplySphere Admin",
        businessName: "SupplySphere",
        email: "admin@supplysphere.local",
        passwordHash: adminHash,
        businessType: "office",
        role: "admin",
        status: "approved",
      },
      { upsert: true, new: true, runValidators: true }
    );
    console.log("Seeded admin account admin@supplysphere.local.");
  } else {
    console.log(
      "SEED_ADMIN_PASSWORD is not set — admin account not seeded."
    );
  }

  console.log(`Seeded ${SAMPLE_PRODUCTS.length} products and 2 demo accounts.`);
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error("Seed failed:", err.message);
  process.exit(1);
});
