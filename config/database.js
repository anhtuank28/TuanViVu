const mongoose = require("mongoose");

module.exports.connect = async () => {
  try {
    await mongoose.connect(process.env.DATABASE);
    console.log("ket noi thanh cong");
    return true;
  } catch (error) {
    console.log(error);
    return false;
  }
};
