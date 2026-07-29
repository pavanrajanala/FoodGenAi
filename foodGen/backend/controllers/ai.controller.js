const catchAsync = require("../middlewares/catchAsyncErrors");
const aiService = require("../services/ai.service");
const FoodItem = require("../models/foodItem");
const Restaurant = require("../models/restaurant");
const { analyzeReviewsWithAI } = require("../services/aiReviewAnalyzer");
const axios = require("axios");

exports.generateFoodAI = catchAsync(async (req, res) => {
  const { name, category, spiceLevel, price } = req.body;
  const trimmedName = typeof name === "string" ? name.trim() : "";
  const trimmedCategory = typeof category === "string" ? category.trim() : "";
  const trimmedSpiceLevel = typeof spiceLevel === "string" ? spiceLevel.trim() : "";

  if (!trimmedName || !trimmedCategory || !trimmedSpiceLevel || price === undefined || price === null || price === "") {
    return res.status(400).json({
      success: false,
      message: "name, category, spiceLevel and price are required",
    });
  }

  try {
    const aiData = await aiService.generateDishDescription({
      name: trimmedName,
      category: trimmedCategory,
      spiceLevel: trimmedSpiceLevel,
      price,
    });

    res.status(200).json({
      success: true,
      data: aiData,
    });
  } catch (error) {
    console.error("AI Generation Error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to generate AI content",
      details: error.message || "Unknown AI error",
    });
  }
});

exports.generateAndSaveFoodAI = catchAsync(async (req, res) => {
  const { foodId } = req.params;

  const food = await FoodItem.findById(foodId);
  if (!food) {
    return res.status(404).json({
      success: false,
      message: "Food item not found",
    });
  }

  try {
    const aiData = await aiService.generateDishDescription({
      name: food.name,
      category: food.category || "Veg",
      spiceLevel: food.spiceLevel || "Medium",
      price: food.price,
    });

    food.aiDescription = aiData.description;
    food.aiTags = aiData.tags;
    food.aiAllergens = aiData.allergens;
    food.aiServes = aiData.serves;
    food.aiBestFor = aiData.bestFor;
    await food.save();

    res.status(200).json({
      success: true,
      message: "AI metadata generated and saved",
      data: aiData,
    });
  } catch (error) {
    console.error("AI Save Error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to generate AI metadata",
      details: error.message || "Unknown AI error",
    });
  }
});

exports.analyzeRestaurantReviews = catchAsync(async(req,res) =>{
    try{
          const {id} = req.params;
          const restaurant = await Restaurant.findById(id);

          if(!restaurant) {
            return res.status(404).json({message:"Restaurant not found"})
          }

          if(!restaurant.reviews.length){
            return res.status(400).json({message:"No reviews to analyze"})
          }

          const aiData = await analyzeReviewsWithAI(restaurant.reviews);

          console.log("AI DATA:", aiData);

          restaurant.reviewSentiment = aiData.sentiment;
          restaurant.reviewSummaryBullets = aiData.summaryBullets;
          restaurant.reviewTopMentions = aiData.topMentions;

          await restaurant.save();
          res.status(200).json({success:true, aiData})
    }catch(error){
        res.status(500).json({message:error.message})
    }
})



exports.addReview = catchAsync(async (req, res) => {
  const { id } = req.params;

  const { name, rating, Comment } = req.body;

  const restaurant = await Restaurant.findById(id);

  if (!restaurant) {
    return res.status(404).json({
      success: false,
      message: "Restaurant not found",
    });
  }

  // Add Review
  restaurant.reviews.push({
    name,
    rating,
    Comment,
  });

  // Update Review Count
  restaurant.numOfReviews =
    restaurant.reviews.length;

  // Update Average Rating
  const totalRatings =
    restaurant.reviews.reduce(
      (sum, review) => sum + review.rating,
      0
    );

  restaurant.ratings =
    totalRatings / restaurant.reviews.length;

  // AI Review Analysis
  try {
    const aiData = await analyzeReviewsWithAI(
      restaurant.reviews
    );

    restaurant.reviewSentiment =
      aiData.sentiment;

    restaurant.reviewSummaryBullets =
      aiData.summaryBullets;

    restaurant.reviewTopMentions =
      aiData.topMentions;
  } catch (error) {
    console.log(
      "AI Analysis Failed:",
      error.message
    );
  }

  await restaurant.save();

  res.status(200).json({
    success: true,
    message: "Review Added Successfully",
    restaurant,
  });
});


// chat assistant endpoint
exports.chatAssistant = catchAsync(async (req, res) => {
  const { message, history = [] } = req.body;

  if (!message || !message.trim()) {
    return res.status(400).json({ success: false, message: "Message is required" });
  }

  const foodItems = await FoodItem.find()
    .select("name category price aiTags aiBestFor restaurant stock")
    .populate("restaurant", "name")
    .limit(40)
    .lean();

  const menuContext = foodItems
    .filter((f) => f.stock > 0)
    .map(
      (f) =>
        `- ${f.name} (₹${f.price}) from ${f.restaurant?.name || "Unknown"} | ${f.category || ""} | tags: ${(f.aiTags || []).join(", ")} | best for: ${(f.aiBestFor || []).join(", ")}`
    )
    .join("\n");

  const systemPrompt = `You are a friendly food ordering assistant for "OrderIt".
Recommend dishes ONLY from the menu list below. Never invent dishes that aren't listed.
If nothing matches, say so honestly and suggest the closest options.
Keep replies short (2-4 sentences), warm, conversational. Mention specific dish and restaurant names.

Available menu items:
${menuContext || "No items currently available."}`;

  try {
    const response = await axios.post(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        model: "llama-3.1-8b-instant",
        messages: [
          { role: "system", content: systemPrompt },
          ...history.slice(-6),
          { role: "user", content: message },
        ],
        temperature: 0.6,
        max_tokens: 300,
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
          "Content-Type": "application/json",
        },
        timeout: 20000,
      }
    );

    const reply = response?.data?.choices?.[0]?.message?.content;

    res.status(200).json({
      success: true,
      reply: reply || "Sorry, I couldn't come up with a suggestion right now.",
    });
  } catch (error) {
    console.error("Chat AI Error:", error.response?.data || error.message);
    res.status(500).json({ success: false, message: "AI assistant is temporarily unavailable" });
  }
});