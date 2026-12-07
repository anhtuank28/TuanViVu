const Tour = require("../../models/tour.model");
const City = require("../../models/city.model");
const Category = require("../../models/category.model");
const quizHelper = require("../../helpers/travel-quiz.helper");

// Thu thập tất cả ID danh mục con thuộc một danh mục gốc (Trong nước / Nước ngoài)
const collectDescendantCategoryIds = (categories = [], rootName = "") => {
  const root = categories.find(
    (c) => String(c.name || "").trim().toLowerCase() === rootName.toLowerCase()
  );
  const idSet = new Set();
  if (!root) return idSet;

  const queue = [String(root._id)];
  idSet.add(String(root._id));

  while (queue.length > 0) {
    const parentId = queue.shift();
    categories.forEach((cat) => {
      const catId = String(cat._id);
      if (String(cat.parent || "") === parentId && !idSet.has(catId)) {
        idSet.add(catId);
        queue.push(catId);
      }
    });
  }
  return idSet;
};

// Tải dữ liệu Tour, City và Category đang hoạt động để chấm điểm Quiz
const loadQuizContext = async () => {
  const [cities, categories, tours] = await Promise.all([
    City.find({ deleted: false, status: "active" }).select("_id name").lean(),
    Category.find({ deleted: false, status: "active" }).select("_id name parent").lean(),
    Tour.find({ deleted: false, status: "active" })
      .select("name slug avatar category time vehicle priceAdult priceNewAdult stockAdult locationFrom locations departureDate ratingAverage ratingQuantity schedules")
      .lean()
  ]);

  const cityMap = new Map();
  cities.forEach((c) => cityMap.set(String(c._id), c.name));

  const domesticCategoryIds = collectDescendantCategoryIds(categories, "Tour Trong Nước");
  const internationalCategoryIds = collectDescendantCategoryIds(categories, "Tour Nước Ngoài");

  return {
    tours,
    cityMap,
    domesticCategoryIds,
    internationalCategoryIds
  };
};

// [GET] /quiz
module.exports.index = async (req, res) => {
  try {
    let initialResult = null;
    if (quizHelper.hasCompleteQuizQuery(req.query)) {
      const context = await loadQuizContext();
      initialResult = quizHelper.evaluateTravelQuiz({
        answers: req.query,
        ...context
      });
    }

    return res.render("client/pages/quiz.pug", {
      pageTitle: "Trắc nghiệm Gu Du lịch | TuanViVu",
      questions: quizHelper.QUIZ_QUESTIONS,
      initialResult
    });
  } catch (error) {
    console.error("[Quiz Index Error]:", error);
    return res.redirect("/");
  }
};

// [POST] /quiz/evaluate
module.exports.evaluate = async (req, res) => {
  try {
    const context = await loadQuizContext();
    const result = quizHelper.evaluateTravelQuiz({
      answers: req.body || {},
      ...context
    });

    return res.json({
      code: "success",
      result
    });
  } catch (error) {
    console.error("[Quiz Evaluate Error]:", error);
    return res.status(500).json({
      code: "error",
      message: "Không thể phân tích kết quả trắc nghiệm lúc này. Vui lòng thử lại!"
    });
  }
};
