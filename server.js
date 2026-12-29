require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const { checkQuestionBank } = require("./services/questionBankManager");
const cors = require("cors");
const Notification = require("./models/Notification");
const adminNotificationsRoute =
	    require("./routes/adminNotifications");
const AdminNotification = require("./models/AdminNotification");
const SecurityLog = require("./models/SecurityLog");
const User = require("./models/User");
const Payment = require("./models/Payment");
const OwnerTransaction = require("./models/OwnerTransaction");
const authRoutes = require("./routes/auth");
const notificationRoutes = require("./routes/notifications");
const adminRoutes = require("./routes/admin");
const gameRoutes = require("./routes/game");
const aiRoutes = require("./routes/ai");
const depositRoutes = require("./routes/deposit");
const withdrawRoutes = require("./routes/withdraw");
const refundExpiredWithdrawals =
	require("./services/withdrawalRefundService");
const app = express();

app.use(cors());
app.use(express.json());

app.use("/auth", authRoutes);
app.use("/notifications", notificationRoutes);
app.use("/admin", adminRoutes);
app.use(
	    "/adminNotifications",
	    adminNotificationsRoute
);
app.use("/game", gameRoutes);
app.use("/ai", aiRoutes);
app.get("/wallet/:username", async (req, res) => {

	    try {

const user = await User.findOne({
	    username: req.params.username
});
		            
		    console.log("WALLET REQUEST:", req.params.username);

		    if (user) {
			        console.log("WALLET DB USER:", {
					        username: user.username,
					        coins: user.coins,
					        id: user._id
					    });
		    }

		            if (!user) {
				                return res.json({
							                success: false,
							                message: "User not found."
							            });
				            }

		            res.json({
				                success: true,
				                username: user.username,
				                coins: user.coins,
				                score: user.score,
				                isAdmin: user.isAdmin || false
				            });

		        } catch (err) {

				        console.error(err);

				        res.json({
						            success: false,
						            message: "Server error."
						        });

				    }

});
app.use("/deposit", depositRoutes);
app.use("/withdraw", withdrawRoutes);
app.get("/mpesa/history/:username", async (req, res) => {

    try {

        const thirtyDaysAgo = new Date();

	    thirtyDaysAgo.setDate(
		        thirtyDaysAgo.getDate() - 30
	    );


	    const payments = await Payment.find({
		        username: req.params.username,
		        createdAt: {
				        $gte: thirtyDaysAgo
				    }
	    }).sort({ createdAt: -1 });
console.log("PAYMENTS FOUND:", payments.length);

	    payments.forEach(p => {
		        console.log({
				        id: p._id,
				        checkoutRequestID: p.checkoutRequestID,
				        status: p.status,
				        amount: p.amount,
				        createdAt: p.createdAt
				    });
	    });
        res.json({
            success: true,
            payments
        });

    } catch (err) {

        console.error(err);

        res.json({
            success: false,
            message: "Could not load deposit history."
        });

    }

});

app.post("/callback", async (req, res) => {

    console.log("========== MPESA CALLBACK ==========");
    console.log(JSON.stringify(req.body, null, 2));

    try {

        const callback = req.body.Body.stkCallback;
        const checkoutRequestID = callback.CheckoutRequestID;

        const payment = await Payment.findOne({
            checkoutRequestID
        });

        if (!payment) {
            return res.json({
                ResultCode: 0,
                ResultDesc: "Accepted"
            });
        }

		if (payment.status === "Completed") {
			    console.log("Duplicate callback ignored:", checkoutRequestID);

			    return res.json({
				            ResultCode: 0,
				            ResultDesc: "Accepted"
				        });
		}
        if (callback.ResultCode === 0) {

            const callbackItems =
                callback.CallbackMetadata?.Item || [];

            let receipt = "";

            callbackItems.forEach(item => {
                if (item.Name === "MpesaReceiptNumber") {
                    receipt = item.Value;
                }
            });

            // Ignore duplicate successful callbacks
		if (payment.status === "Completed") {

			    console.log("⚠️ Duplicate successful callback ignored.");

			    return res.json({
				            ResultCode: 0,
				            ResultDesc: "Already processed"
				        });

		}

		payment.status = "Completed";
		payment.mpesaReceipt = receipt;

		await payment.save();
		await OwnerTransaction.create({

			    type: "Deposit",

			    username: payment.username,

			    amount: payment.amount,

			    description:
			    "M-Pesa Deposit"

		});

            console.log("Receipt saved:", receipt);

            const user = await User.findOne({
		        username: payment.username
	    });
		console.log("CALLBACK DB USER:", {
			    username: user.username,
			    coins: user.coins,
			    id: user._id
		});

		console.log("Payment username:", payment.username);

		if (!user) {

			    console.log("❌ USER NOT FOUND");

		} else {

			    console.log("Coins BEFORE:", user.coins);

			    // 1 KSh = 1 Coin
			    user.coins += payment.amount;
			
			       console.log("Coins AFTER ADD:", user.coins);
			
			         // First deposit referral reward
		              if (user.referredBy && !user.referralRewardPaid) {

                    const referrer = await User.findOne({
                        referralCode: user.referredBy
                    });

                    if (referrer) {

                        referrer.coins += 20;
		

			    // Mark referral reward as paid immediately
			     user.referralRewardPaid = true;
			    
			    // // Save immediately so it can never be rewarded twice
			     await referrer.save();
			     await user.save();
			    const verifyUser = await User.findById(user._id);

			    console.log("AFTER SAVE VERIFY:", {
				        username: verifyUser.username,
				        coins: verifyUser.coins,
				        id: verifyUser._id
			    });
			    
			    await SecurityLog.create({
			        username: user.username,
			           event: "Deposit",
			              description: `Deposited KSh ${payment.amount}.`
			              });
			    
			               await Notification.create({
			                 username: referrer.username,
			                  title: "🎁 Referral Reward",
			                           message: `You earned 20 bonus coins because ${user.username} completed their first deposit.`,
			                              action: "wallet"
			                             });
			    


                        console.log(
                            `🎁 Referral reward: ${referrer.username} and ${user.username} received 20 coins each`
                        );
                    }
                }

// Always save deposit coins
			 await user.save();
			
			 console.log("✅ User saved successfully. Coins in database:", user.coins);
		    await Notification.create({
			        username: user.username,
			        title: "Deposit Successful",
			        message: `Your deposit of KSh ${payment.amount} was received. ${payment.amount} coins have been added to your wallet.`,
			        read: false
		    });
		    await AdminNotification.create({
			        title: "💳 Deposit Completed",
			        message: `${user.username} deposited KSh ${payment.amount}.`,
			        type: "deposit",
			        action: "ownerWallet"
		    });

                console.log(
                    `✅ ${payment.amount} coins added to ${user.username}`
                );
            }

        } else {

		    // Ignore duplicate callbacks after a successful payment
		if (payment.status === "Completed") {
		   return res.json({
		        ResultCode: 0,
		                  ResultDesc: "Accepted"
		                      });
	                    }
		
		                    payment.status = "Failed";
		                    await payment.save();
		
		                     await Notification.create({
		                           username: payment.username,
		                             title: "❌ Deposit Failed",
		                                   message: "Your M-Pesa deposit was not completed. Please try again.",
		                                        read: false
		                                       });

		    await AdminNotification.create({
			            title: "❌ Deposit Failed",
			            message: `${payment.username}'s deposit failed.`,
			            type: "depositError",
			            action: "ownerWallet"
			        });

		    console.log(
			            `❌ Payment failed for ${payment.username}. ResultCode: ${callback.ResultCode}`
			        );
	}

        return res.json({
            ResultCode: 0,
            ResultDesc: "Accepted"
        });

    } catch (err) {

        console.error(err);

        return res.json({
            ResultCode: 0,
            ResultDesc: "Accepted"
        });

    }

});


app.get("/", (req, res) => {
    res.json({
        success: true,
        app: "SmartWin Kenya V3",
        status: "Running"
    });
});

const PORT = process.env.PORT || 10000;

mongoose.connect(process.env.MONGODB_URI)
.then(() => {

    console.log("✅ MongoDB Connected");

app.get("/payment-status/:checkoutRequestID", async (req, res) => {

	    try {

		            const payment = await Payment.findOne({
				                checkoutRequestID: req.params.checkoutRequestID
				            });

		            if (!payment) {

				                return res.json({
							                success: false,
							                message: "Payment not found"
							            });

				            }


		            return res.json({

				                success: true,

				                status: payment.status,

				                username: payment.username,

				                amount: payment.amount

				            });


		        } catch (err) {

				        console.error(err);

				        res.json({

						            success: false,

						            message: "Server error"

						        });

				    }

});

    app.listen(PORT, () => {

	        console.log(`🚀 Server running on port ${PORT}`);

	        checkQuestionBank();
	        refundExpiredWithdrawals();

	     //   Check question bank every 10 minutes
	        setInterval(() => {

			        checkQuestionBank();

			    }, 1000 * 60 * 10);

	      //  Check expired withdrawals every 10 minutes
	        setInterval(() => {

			        refundExpiredWithdrawals();

			    }, 1000 * 60 * 10);

    });

})
.catch(err => {
    console.error(err);
});

