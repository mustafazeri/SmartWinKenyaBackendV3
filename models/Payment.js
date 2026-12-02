const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema({
	  username: {
		      type: String,
		      required: true
		    },
	  phone: {
		      type: String,
		      required: true
		    },
	  checkoutRequestID: {
		      type: String,
		      required: true,
		      unique: true
		    },
	  amount: {
		      type: Number,
		      required: true
		    },
	  status: {
		      type: String,
		      default: "Pending"
	  },
	mpesaReceipt: {
		    type: String,
		    default: ""
	}
}, {
	  timestamps: true
});
paymentSchema.index(
	    { createdAt: 1 },
	    { expireAfterSeconds: 60 * 60 * 24 * 30 }
);
module.exports = mongoose.model("Payment", paymentSchema);
