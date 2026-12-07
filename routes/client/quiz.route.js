const router = require("express").Router();
const quizController = require("../../controllers/client/quiz.controller");

router.get("/", quizController.index);
router.post("/evaluate", quizController.evaluate);

module.exports = router;
