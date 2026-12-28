const mongoose = require("mongoose");

const withdrawalSchema = new mongoose.Schema({

    username: {
        type: String,
        required: true
    },

    phone: {
        type: String,
        required: true
    },

    coins: {
        type: Number,
        required: true
    },

    amount: {
        type: Number,
        required: true
    },

    status: {
	        type: String,
	        default: "Pending"
    },

	conversationID: {
		    type: String,
		    default: ""
	},

	originatorConversationID: {
		    type: String,
		    default: ""
	},

	retried: {
		    type: Boolean,
		    default: false
	}

}, {
    timestamps: true
});
withdrawalSchema.index(
	    { createdAt: 1 },
	    { expireAfterSeconds: 60 * 60 * 24 * 30 }
);
module.exports = mongoose.model("Withdrawal", withdrawalSchema);
