import express from "express";
import { convertCurrency, getExchangeRatesController, detectCountryController } from "../controllers/currencyController.js";

const router = express.Router();

// Get exchange rates (cached from Redis)
router.get("/exchange-rates", getExchangeRatesController);

// Detect user's country & suggested currency
router.get("/detect-country", detectCountryController);

// Convert currency
router.post("/convert", convertCurrency);

export default router;

