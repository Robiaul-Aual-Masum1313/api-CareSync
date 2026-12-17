import { Router } from "express";

// Fictional records for the public preview until the database is connected.
const doctors = [
  { name: "Farah Ahmed", specialty: "Cardiology", city: "Dhaka", clinic: "Gulshan Heart Centre", rating: 4.9, fee: 1200 },
  { name: "Rafiq Hasan", specialty: "Neurology", city: "Chattogram", clinic: "Bayview Clinic", rating: 4.8, fee: 1500 },
  { name: "Nadia Karim", specialty: "Pediatrics", city: "Sylhet", clinic: "Meadow Children’s Clinic", rating: 4.9, fee: 800 },
  { name: "Sadia Akter", specialty: "Dermatology", city: "Dhaka", clinic: "Dhanmondi Skin Centre", rating: 4.7, fee: 900 },
  { name: "Imran Ali", specialty: "Orthopedics", city: "Khulna", clinic: "Riverbend Clinic", rating: 4.6, fee: 1000 },
  { name: "Meher Khan", specialty: "General Medicine", city: "Dhaka", clinic: "Lakeview Medical Centre", rating: 4.8, fee: 700 },
];

export const home = Router();

home.get("/", (_req, res) => {
  res.json({
    demo: true,
    departments: [...new Set(doctors.map(d => d.specialty))],
    specialists: [...doctors].sort((a, b) => b.rating - a.rating),
  });
});
