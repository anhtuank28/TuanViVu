const mongoose = require("mongoose");

const tripPlanSchema = new mongoose.Schema(
  {
    shareCode: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true
    },
    preferences: {
      departureCityId: { type: String, default: "" },
      departureCityName: { type: String, default: "Toàn quốc" },
      destination: { type: String, default: "AI gợi ý điểm đến phù hợp" },
      days: { type: Number, required: true, min: 1, max: 10 },
      budget: { type: Number, required: true, min: 500000 },
      adults: { type: Number, required: true, min: 1, max: 50 },
      children: { type: Number, default: 0, min: 0, max: 50 },
      styles: { type: [String], default: [] },
      pace: {
        type: String,
        enum: ["relaxed", "balanced", "packed"],
        default: "balanced"
      },
      note: { type: String, default: "" }
    },
    planData: {
      type: mongoose.Schema.Types.Mixed,
      required: true
    },
    matchedTourIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Tour"
      }
    ],
    aiMeta: {
      modelUsed: { type: String, default: "local-smart-planner" },
      isFallback: { type: Boolean, default: false },
      generationTimeMs: { type: Number, default: 0 }
    },
    deleted: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true
  }
);

const TripPlan = mongoose.model("TripPlan", tripPlanSchema, "trip_plans");
module.exports = TripPlan;
