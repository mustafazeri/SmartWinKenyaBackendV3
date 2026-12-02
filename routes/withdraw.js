const express = require("express");
const router = express.Router();
const Notification = require("../models/Notification");
const SecurityLog =
	require("../models/SecurityLog");
const AdminNotification = require("../models/AdminNotification");
const User = require("../models/User");
const Withdrawal = require("../models/Withdrawal");

router.post("/", async (req, res) => {

    try {

        const { username, phone, coins } = req.body;

        if (!username || !phone || !coins) {
            return res.json({
                success: false,
                message: "Please fill all fields."
            });
        }

        const user = await User.findOne({ username });

        if (!user) {
            return res.json({
                success: false,
                message: "User not found."
            });
        }

        if (user.coins < Number(coins)) {
            return res.json({
                success: false,
                message: "Not enough coins."
            });
        }

        // 1 coin = 1 KSh
        
	    const amount = Number(coins);

        user.coins -= Number(coins);
        user.totalWithdrawn += amount;

        await user.save();

        await Withdrawal.create({
            username,
            phone,
            coins: Number(coins),
            amount,
            status: "Pending"
        });
	    await Notification.create({
		        username,
		        title: "Withdrawal Submitted",
		        message: `Your withdrawal request for KSh ${amount} has been received and is awaiting approval.`,
		        read: false
	    });
	    await AdminNotification.create({
		        title: "💸 New Withdrawal Request",
		        message: `${username} requested a withdrawal of KSh ${amount}.`,
		        type: "withdrawRequest",
		        action: "withdrawalAdmin"
	    });

        res.json({
		    success: true,
		    message: "✅ Withdrawal request submitted successfully.\n\nProcessing time is up to 48 hours. You can track its status in your Wallet."
	});

    } catch (err) {

        console.error(err);

        res.json({
            success: false,
            message: "Server error."
        });

    }

});
router.get("/:username", async (req, res) => {

	    try {

		            const thirtyDaysAgo = new Date();

		    thirtyDaysAgo.setDate(
			        thirtyDaysAgo.getDate() - 30
		    );


		    const withdrawals = await Withdrawal.find({
			        username: req.params.username,
			        createdAt: {
					        $gte: thirtyDaysAgo
					    }
		    }).sort({ createdAt: -1 });

		            res.json({
				                success: true,
				                withdrawals
				            });

		        } catch (err) {

				        console.error(err);

				        res.json({
						            success: false,
						            message: "Server error."
						        });

				    }

});

module.exports = router;
