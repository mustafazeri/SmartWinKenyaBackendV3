const express = require("express");
const router = express.Router();
const axios = require("axios");
const Notification = require("../models/Notification");
const GameSession = require("../models/GameSession");
const SecurityLog =
	require("../models/SecurityLog");
const QuizResult = require("../models/QuizResult");
const AdminNotification = require("../models/AdminNotification");
const User = require("../models/User");
const bcrypt = require("bcryptjs");
const Payment = require("../models/Payment");
const OwnerTransaction = require("../models/OwnerTransaction");
const OwnerWallet = require("../models/OwnerWallet");
const Withdrawal = require("../models/Withdrawal");


async function checkAdmin(req, res) {

	    const username = req.headers.username;

	    if (!username) {
		            res.json({
				                success: false,
				                message: "Access denied."
				            });
		            return null;
		        }

	    const user = await User.findOne({
		            username
		        });

	    if (!user || !user.isAdmin) {
		            res.json({
				                success: false,
				                message: "Access denied."
				            });
		            return null;
		        }

	    return user;
}
router.get("/check", async (req, res) => {

	    try {

		            const admin = await checkAdmin(req, res);

		            if (!admin) return;

		            res.json({
				                success: true,
				                isAdmin: true
				            });

		        } catch (err) {

				        console.error(err);

				        res.json({
						            success: false,
						            isAdmin: false
						        });

				    }

});

// Dashboard statistics
router.get("/stats", async (req, res) => {
    try {
	    const admin = await checkAdmin(req, res);

	    if (!admin) return;
        const totalUsers = await User.countDocuments();
        const totalDeposits = await Payment.countDocuments({ status: "Completed" });
        const totalWithdrawals = await Withdrawal.countDocuments();
        const completedWithdrawals = await Withdrawal.countDocuments({
            status: "Completed"
        });

        res.json({
            success: true,
            totalUsers,
            totalDeposits,
            totalWithdrawals,
            completedWithdrawals
        });

    } catch (err) {
        console.error(err);
        res.json({
            success: false,
            message: "Server error."
        });
    }
});

// Deposit history
router.get("/deposits", async (req, res) => {
    try {
	    const admin = await checkAdmin(req, res);

	    if (!admin) return;
        const deposits = await Payment.find(dateFilter)
	        .sort({ createdAt: -1 });

        res.json({
            success: true,
            deposits
        });

    } catch (err) {
        console.error(err);
        res.json({
            success: false,
            message: "Server error."
        });
    }
});
// Withdrawal history
router.get("/withdrawals", async (req, res) => {
    try {
	    const admin = await checkAdmin(req, res);

	    if (!admin) return;
        const withdrawals = await Withdrawal.find()
	        .sort({ createdAt: -1 });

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

// Approve withdrawal
router.post("/withdraw/approve", async (req, res) => {
    try {const admin = await checkAdmin(req, res);

	    if (!admin) return;

        const { id } = req.body;

        const withdrawal = await Withdrawal.findById(id);

        if (!withdrawal) {
            return res.json({
                success: false,
                message: "Withdrawal not found."
            });
        }
	    if (
		        withdrawal.status === "Processing" ||
		        withdrawal.status === "Completed"
	    ) {
		        return res.json({
				        success: false,
				        message: "This withdrawal has already been processed."
				    });
	    }
	    const auth = Buffer.from(
		        process.env.CONSUMER_KEY + ":" +
		        process.env.CONSUMER_SECRET
	    ).toString("base64");

	    const tokenResponse = await axios.get(
		        "https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials",
		        {
				        headers: {
						            Authorization: `Basic ${auth}`
						        }
				    }
	    );

	    
	    const securityCredential = process.env.SECURITY_CREDENTIAL;
const receiverPhone = withdrawal.phone.startsWith("07")
	        ? "254" + withdrawal.phone.substring(1)
	        : withdrawal.phone;

	    console.log("B2C RECEIVER:", receiverPhone);
	    const b2cResponse = await axios.post(
		
		        "https://sandbox.safaricom.co.ke/mpesa/b2c/v1/paymentrequest",
		        {
				        InitiatorName: process.env.INITIATOR_NAME,
				        SecurityCredential: securityCredential,
				        CommandID: "BusinessPayment",
				        Amount: withdrawal.amount,
				        PartyA: process.env.BUSINESS_SHORT_CODE,
				        PartyB: receiverPhone,
				        Remarks: "SmartWin Withdrawal",
				        QueueTimeOutURL: process.env.B2C_TIMEOUT_URL,
				        ResultURL: process.env.B2C_RESULT_URL,
				        Occasion: "Withdrawal"
				    },
		        {
				        headers: {
						            Authorization: `Bearer ${tokenResponse.data.access_token}`
						        }
				    }
	    );
	    console.log("B2C RESPONSE:", b2cResponse.data);
	   // Save Safaricom conversation IDs
	    withdrawal.conversationID = b2cResponse.data.ConversationID;
	    withdrawal.originatorConversationID =
		        b2cResponse.data.OriginatorConversationID;

	    await withdrawal.save();
	
	    if (b2cResponse.data.ResponseCode !== "0") {
		        return res.json({
				        success: false,
				        message: "Safaricom rejected the B2C payment.",
				        response: b2cResponse.data
				    });
	    }
	    
	    await Notification.create({
		        username: withdrawal.username,
		        title: "Withdrawal Processing",
		        message: `Your withdrawal of KSh ${withdrawal.amount} is being processed by M-Pesa.`,
		        read: false
	    });

	    withdrawal.status = "Processing";
	    await withdrawal.save();

	    res.json({
		        success: true,
		        message: "Withdrawal request sent to M-Pesa."
	    });

    } catch (err) {

	        console.error("WITHDRAW APPROVE ERROR:", err.response?.data || err.message);

	        res.json({
			        success: false,
			        message: err.response?.data || err.message
			    });

    }
});
// Reject withdrawal
router.post("/withdraw/reject", async (req, res) => {
    try {const admin = await checkAdmin(req, res);

	    if (!admin) return;

        const { id } = req.body;

        const withdrawal = await Withdrawal.findById(id);

        if (!withdrawal) {
            return res.json({
                success: false,
                message: "Withdrawal not found."
            });
        }
	    if (withdrawal.status !== "Pending") {
		        return res.json({
				        success: false,
				        message: "This withdrawal has already been processed."
				    });
	    }

        const user = await User.findOne({
            username: withdrawal.username
        });

        if (user) {
          if (withdrawal.status === "Rejected") {
		      return res.json({
			              success: false,
			              message: "Withdrawal already refunded."
			          });
	  }
		user.coins += withdrawal.coins;
            await user.save();
        }

        withdrawal.status = "Rejected";
        await withdrawal.save();

	    await Notification.create({
		        username: withdrawal.username,
		        title: "Withdrawal Rejected",
		        message: `Your withdrawal request for KSh ${withdrawal.amount} was rejected. The coins have been returned to your wallet.`,
		        read: false
	    });

	    res.json({
		        success: true,
		        message: "Withdrawal rejected."
	    });
    } catch (err) {

        console.error(err);

        res.json({
            success: false,
            message: "Server error."
        });

    }
});
router.post("/withdraw/retry", async (req, res) => {

	    try {

		            const admin = await checkAdmin(req, res);

		            if (!admin) return;

		            const { id } = req.body;

		            const withdrawal = await Withdrawal.findById(id);

		            if (!withdrawal) {

				                return res.json({
							                success: false,
							                message: "Withdrawal not found."
							            });

				            }

		            if (
				                withdrawal.status !== "Failed" &&
				                withdrawal.status !== "Refunded"
				            ) {

				                return res.json({
							                success: false,
							                message: "Only failed or refunded withdrawals can be retried."
							            });

				            }

		            withdrawal.status = "Pending";

		            await withdrawal.save();

		            res.json({
				                success: true,
				                message: "Withdrawal has been returned to Pending. You can now approve it again."
				            });

		        } catch (err) {

				        console.error(err);

				        res.json({
						            success: false,
						            message: "Server error."
						        });

				    }

});
// Owner Withdraw
 router.post("/ownerWithdraw", async (req, res) => {

    try {

            const admin = await checkAdmin(req, res);

                     if (!admin) return;

                             const {
                                        phone,
                                                    amount,
                                                                 adminPassword
                                                                         } = req.body;

                                                                                const passwordOk = await bcrypt.compare(
											    adminPassword,
											    admin.securityPassword
										);

	    if (!passwordOk) {

		        await SecurityLog.create({
				        username: admin.username,
				        event: "Wrong Admin Password",
				        description: "An incorrect admin password was entered while attempting an owner withdrawal."
				    });

		        return res.json({
				        success: false,
				        message: "Wrong admin password."
				    });

	    }

                                                                                                                                                                const transactions = await OwnerTransaction.find();

	    let totalDeposits = 0;
	    let totalWithdrawals = 0;
	    let totalOwnerWithdrawals = 0;
	    let totalStakes = 0;
	    let totalAdminAdditions = 0;
	    let totalAdminRemovals = 0;
	    let totalRewards = 0;

	    transactions.forEach(t => {

		        if (t.type === "Deposit")
			            totalDeposits += t.amount;

		        if (t.type === "Withdrawal")
			            totalWithdrawals += t.amount;

		        if (t.type === "Owner Withdrawal")
			            totalOwnerWithdrawals += t.amount;

		        if (
				        t.type === "Game Stake" ||
				        t.type === "Daily Challenge"
				    )
			            totalStakes += t.amount;

		        if (t.type === "Admin Coin Addition")
			        totalAdminAdditions += t.amount;

		    if (t.type === "Admin Coin Removal")
			        totalAdminRemovals += t.amount;

		    if (
			        t.type === "Reward" ||
			        t.type === "Game Reward" ||
			        t.type === "Daily Challenge Reward"
		    )
			        totalRewards += t.amount;

	    });

	    const availableCash =
		        totalDeposits +
		        totalStakes +
		        totalAdminAdditions -
		        totalWithdrawals -
		        totalOwnerWithdrawals;

	    const profit =
		        totalStakes +
		        totalAdminRemovals -
		        totalRewards -
		        totalOwnerWithdrawals;

	    if (Number(amount) <= 0) {

		        return res.json({
				        success: false,
				        message: "Invalid withdrawal amount."
				    });

	    }

	    if (Number(amount) > availableCash) {

		        return res.json({
				        success: false,
				        message: "Not enough available business cash."
				    });

	    }

	    if (Number(amount) > profit) {

		        return res.json({
				        success: false,
				        message: `Not enough profit available.\nAvailable Profit: KSh ${profit}`
				    });

	    }
               const auth = Buffer.from(
        process.env.CONSUMER_KEY + ":" +
        process.env.CONSUMER_SECRET
	       ).toString("base64");

    const tokenResponse = await axios.get(
        "https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials",
        {
	        headers: {
		            Authorization: `Basic ${auth}`
		        }
	    }
    );

    const receiverPhone = phone.startsWith("07")
        ? "254" + phone.substring(1)
        : phone;

    const b2cResponse = await axios.post(
        "https://sandbox.safaricom.co.ke/mpesa/b2c/v1/paymentrequest",
        {
	        InitiatorName: process.env.INITIATOR_NAME,
	        SecurityCredential: process.env.SECURITY_CREDENTIAL,
	        CommandID: "BusinessPayment",
	        Amount: Number(amount),
	        PartyA: process.env.BUSINESS_SHORT_CODE,
	        PartyB: receiverPhone,
	        Remarks: "Owner Withdrawal",
	        QueueTimeOutURL: process.env.B2C_TIMEOUT_URL,
	        ResultURL: process.env.B2C_RESULT_URL,
	        Occasion: "Owner Withdrawal"
	    },
        {
	        headers: {
		            Authorization: `Bearer ${tokenResponse.data.access_token}`
		        }
	    }
    );

    console.log("OWNER B2C RESPONSE:", b2cResponse.data);

    if (b2cResponse.data.ResponseCode !== "0") {
        return res.json({
	        success: false,
	        message: "Safaricom rejected the owner withdrawal.",
	        response: b2cResponse.data
	    });
    
    }
   await OwnerTransaction.create({
	       type: "Owner Withdrawal",
	       username: admin.username,
	       amount: Number(amount),
	       description: "Owner withdrew business cash"
   });

	    await SecurityLog.create({
		        username: admin.username,
		        event: "Owner Withdrawal",
		        description: `Owner withdrew KSh ${amount} from business cash.`
	    });

	    await AdminNotification.create({

	    title: "💸 Owner Withdrawal",

	    message: `Owner withdrew KSh ${amount} from business cash.`,

	    type: "finance",

	    action: "ownerWallet",

	    read: false

});
	    await Notification.create({

		        username: admin.username,

		        title: "Owner Withdrawal",

		        message: `Owner withdrew KSh ${amount} from business cash.`,

		        type: "admin",

		        action: "ownerWallet",

		        read: false

	    });

	    res.json({
		        success: true,
		        message: "Owner withdrawal request sent to M-Pesa."
	    });
    } catch (err) {

                                                                                                                                                                             console.error(err);

                                                                                                                                                                                   res.json({
                                                                                                                                                                                                success: false,
                                                                                                                                                                                                            message: "Server error."
                                                                                                                                                                                                                    });

                                                                                                                                                                                                                      }

                                                                                                                                                                                                                         });
router.post("/addCoins", async (req, res) => {

	    try{
		    const admin = await checkAdmin(req, res);

		    if (!admin) return;

		            const {
				                username,
				                usernames,
				                coins,
				                adminPassword
				            } = req.body;

		            const passwordOk = await bcrypt.compare(
				        adminPassword,
				        admin.securityPassword
			    );

		    if (!passwordOk) {

			        await SecurityLog.create({
					        username: admin.username,
					        event: "Wrong Admin Password",
					        description: "An incorrect admin password was entered while attempting to add coins."
					    });

			        return res.json({
					        success: false,
					        message: "Wrong admin password."
					    });

		    }


		             // Bulk add
		          if(Array.isArray(usernames) && usernames.length > 0){
		    
		                       let updated = 0;
		                                 let skipped = 0;
		    
		                                               for(const name of usernames){
		    
		                                                               const user = await User.findOne({
		                                                                                  username:name
		                                                                                                 });
		    
		                                                                                                                    if(!user){
		                                                                                                                                     skipped++;
		                                                                                                                                                       continue;
		                                                                                                                                                                           }
		    
		                                                                                                                                                                                           user.coins += Number(coins);
		    
		                                                                                                                                                                                                          await user.save();
		    await Notification.create({
			        username: user.username,
			        title: "🎁 Bonus Received",
			        message: `Congratulations! You received a bonus of ${coins} coins from SmartWin Kenya.`,
			        read: false
		    });
		      await SecurityLog.create({
			          username: admin.username,
			          event: "Admin Coin Addition",
			          description: `Added ${coins} coins to ${user.username}.`
		      });
								       await OwnerTransaction.create({
		    
		                                                                                                                                                                                                type: "Admin Coin Addition",
		    
		                                                                                                                                                                                                                                                                   username:name,
		    
		                                                                                                                                                                                                                                                                                      amount:Number(coins),
		
		                                                                                                                                                                                                                                                                                                           description: "Admin coin addition",
		    
		                                                                                                                                                                                                                                                                                                                               status:"Completed"
		
		                                                                                                                                                                                                                                                                                                                                              });
		    
		                                                                                                                                                                                                                                                                                                                                                              updated++;
		    
		                                                                                                                                                                                                                                                                                                                                                                          }
		    
		                                                                                                                                                                                                                                                                                                                                                                                      return res.json({
		    
		                                                                                                                                                                                                                                                                                                                                                                                                     success:true,
		    
		                                                                                                                                                                                                                                                                                                                                                                                                                       updated,
		    
		                                                                                                                                                                                                                                                                                                                                                                                                                                       skipped
		    
		                                                                                                                                                                                                                                                                                                                                                                                                                                                 });
		    
		                                                                                                                                                                                                                                                                                                                                                                                                                                                          }
		    
		    
		                                                                                                                                                                                                                                                                                                                                                                                                                                                                    // Single user add
		                                                                                                                                                                                                                                                                                                                                                                                                                                                                            const user = await User.findOne({ username });
		    
		                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   if(!user){
		    
		                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            return res.json({
		    
		                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               success:false,
		    
		                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             message:"User not found."
		    
		                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           });
		    
		                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                }
		    
		                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         user.coins += Number(coins);
		    
		                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  await user.save();
		    
		                                                                                                await Notification.create({
															    username: user.username,
															    title: "🎁 Bonus Received",
															    message: `Congratulations! You received a bonus of ${coins} coins from SmartWin Kenya.`,
															    read: false
														});
		    await OwnerTransaction.create({
		    
																																																																								   type: "Admin Coin Addition",
		    
		                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 username:username,
		    
		                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                amount:Number(coins),
		    
		                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          description: "Admin coin addition",                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              status:"Completed"
		    
		                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               });
		    
		                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     res.json({
		    
		                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   success:true,
		    
		                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              balance:user.coins
		    
		                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       });
		    
		                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          }catch(err){
		    
		                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  console.error(err);
		    
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      res.json({

                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  success:false,

                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               message:"Server error."

                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        });

                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          }

                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           });
// GET ALL USERS FOR ADMIN COIN MANAGEMENT
 router.get("/users", async (req, res) => {

   try {

            const users = await User.find({})
                   .select("username coins");


                            res.json({

                                       success: true,

                                                    users

                                                            });


                                                               } catch(err){

                                                                         console.error(err);

                                                                                 res.json({

                                                                                            success:false,

                                                                                                        message:"Failed loading users"

                                                                                                                });

                                                                                                                   }

                                                                                                                    });
// Remove Coins
 router.post("/removeCoins", async (req, res) => {

   try {
	   const admin = await checkAdmin(req, res);

	   if (!admin) return;

           const { username, usernames, coins, adminPassword } = req.body;

                 const passwordOk = await bcrypt.compare(
			     adminPassword,
			     admin.securityPassword
		 );

	   if (!passwordOk) {

		       await SecurityLog.create({
			               username: admin.username,
			               event: "Wrong Admin Password",
			               description: "An incorrect admin password was entered while attempting to remove coins."
			           });

		       return res.json({
			               success: false,
			               message: "Wrong admin password."
			           });

	   }
	   

                                                                                         if (Array.isArray(usernames) && usernames.length > 0) {

												     let updated = 0;
												     let skipped = 0;

												     for (const name of usernames) {

													             const user = await User.findOne({ username: name });

													             if (!user || user.coins < Number(coins)) {
															                 skipped++;
															                 continue;
															             }

													             user.coins -= Number(coins);
													             await user.save();
							await SecurityLog.create({
								    username: user.username,
								    event: "Admin Coin Removal",
								    description: `Admin removed ${coins} coins from ${user.username}.`
							});
													     await OwnerTransaction.create({
														     type: "Admin Coin Removal",
															                 username: name,
															                 amount: Number(coins),
															                 description: "Admin coin removal",
															                 status: "Completed"
															             });

													             updated++;
													         }

												     return res.json({
													             success: true,
													             updated,
													             skipped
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
                                                                                                                                                                                                                            message: "User does not have enough coins."
                                                                                                                                                                                                                                          });

                                                                                                                                                                                                                                                 }


                                                                                                                                                                                                                                                          user.coins -= Number(coins);

	   await user.save();

	   await OwnerTransaction.create({

		       type: "Admin Coin Adjustment",

		       username: username,

		       amount: Number(coins),

		       description: "Admin coin removal",

		       status: "Completed"

	   });


	   res.json({

		       success: true,

		       balance: user.coins

	   });


                                        
 } catch (err) {

	     console.error("REMOVE COINS ERROR:", err);

	     res.json({
		             success: false,
		             message: err.message
		         });

 }

                                                                                                                                                                                                                                                                                                                                                                                 });
router.post("/deleteUser", async (req, res) => {

	    try {

		            const { username, adminPassword } = req.body;

		    const admin = await User.findOne({
			        username: req.headers.username
		    });

		    if (!admin || !admin.isAdmin) {
			        return res.json({
					        success: false,
					        message: "Unauthorized."
					    });
		    }
		            const passwordOk = await bcrypt.compare(
				        adminPassword,
				        admin.securityPassword
			    );

		    if (!passwordOk) {

			        await SecurityLog.create({
					        username: admin.username,
					        event: "Wrong Admin Password",
					        description: "An incorrect admin password was entered while attempting to delete a user account."
					    });

			        return res.json({
					        success: false,
					        message: "Wrong admin password."
					    });

		    }

		            const user = await User.findOne({ username });

		            if (!user) {
				                return res.json({
							                success: false,
							                message: "User not found."
							            });
				            }
		    if (user.isAdmin) {

			        return res.json({
					        success: false,
					        message: "Administrator accounts cannot be deleted."
					    });

		    }

		            await Notification.deleteMany({
				                username: username
				            });

		            await Payment.deleteMany({
				                username: username
				            });

		            await Withdrawal.deleteMany({
				                username: username
				            });

		            await GameSession.deleteMany({
				                username: username
				            });

		            await QuizResult.deleteMany({
				                username: username
				            });
await SecurityLog.create({
	    username,
	    event: "Account Deleted",
	    description: "Account deleted by administrator."
});
		         
		    await User.deleteOne({
				                username: username
				            });

		            await AdminNotification.create({
				                title: "👤 Account Removed",
				                message: `The account "${username}" was permanently removed by the administrator.`,
				                type: "accountRemoval",
				                action: "userManagement"
				            });

await SecurityLog.create({
	    username,
	    event: "Admin Deleted User",
	    description: `Admin permanently deleted ${username}.`
});

		            res.json({
				                success: true,
				                message: "Account removed successfully."
				            });

		        } catch (err) {

				        console.error(err);

				        res.json({
						            success: false,
						            message: "Server error."
						        });

				    }

});
// SEARCH USER
 router.get("/user/:username", async (req, res) => {

   try {

          const user = await User.findOne({
                       username: req.params.username
                                 });

                                        if (!user) {

                                                  return res.json({
                                                                   success: false,
                                                                                    message: "User not found."
                                                                                                });
                                                                                                        }

                                                                                                            res.json({
                                                                                                                          success: true,
                                                                                                                                       user: {
                                                                                                                                                        username: user.username,
                                                                                                                                                                       coins: user.coins,
                                                                                                                                                                                       score: user.score
                                                                                                                                                                                                   }
                                                                                                                                                                                                           });


                                                                                                                                                                                                               } catch (err) {
                                                                                                                                                                                                                        console.error(err);
                                                                                                                                                                                                                                res.json({
                                                                                                                                                                                                                                           success: false,
                                                                                                                                                                                                                                                       message: "Server error."
                                                                                                                                                                                                                                                                 });

                                                                                                                                                                                                                                                                     }

                                                                                                                                                                                                                                                                     });
// OWNER WALLET
 router.get("/ownerWallet", async (req, res) => {

     try {

           const admin = await checkAdmin(req, res);

                   if (!admin) return;
	     const period = req.query.period || "all";

	     let dateFilter = {};

	     if (period === "today") {

		         const start = new Date();
		         start.setHours(0, 0, 0, 0);

		         dateFilter.createdAt = { $gte: start };

	     } else if (period === "week") {

		         const weekAgo = new Date();
		         weekAgo.setDate(weekAgo.getDate() - 7);

		         dateFilter.createdAt = { $gte: weekAgo };

	     } else if (period === "month") {

		         const monthAgo = new Date();

		         monthAgo.setDate(
				         monthAgo.getDate() - 30
				     );

		         dateFilter.createdAt = {
				         $gte: monthAgo
				     };

	     }


                           const transactions = await OwnerTransaction.find(dateFilter)
	     .sort({
		         createdAt: -1
	     });


                                                          let totalDeposits = 0;
                                                                   let totalWithdrawals = 0;
                 
	     let totalOwnerWithdrawals = 0;

	     let totalStakes = 0;
                                                                                   let totalRewards = 0;
	     let totalAdminAdditions = 0;
	     let totalAdminRemovals = 0;


                                

transactions.forEach(t => {

	    if (t.type === "Admin Coin Addition")
		    totalAdminAdditions += t.amount;

	if (t.type === "Admin Coin Removal")
		    totalAdminRemovals += t.amount;

	    if (t.type === "Deposit")
		        totalDeposits += t.amount;

	    if (t.type === "Withdrawal")
		        totalWithdrawals += t.amount;

	    if (t.type === "Owner Withdrawal")
		        totalOwnerWithdrawals += t.amount;

	    if (
		            t.type === "Game Stake" ||
		            t.type === "Daily Challenge"
		        )
		        totalStakes += t.amount;

	    if (
		            t.type === "Reward" ||
		            t.type === "Daily Challenge Reward" ||
		            t.type === "Game Reward"
		        )
		        totalRewards += t.amount;

});



	     const visibleTransactions = transactions.filter(
		         t =>
		         t.type === "Owner Withdrawal" ||
		         t.username !== admin.username
	     );

	     res.json({

	         success: true,

	         totalDeposits,

	         totalWithdrawals,

	         totalOwnerWithdrawals,

	         totalStakes,

	         totalRewards,

	         availableCash:
		         totalDeposits +
		         totalStakes +
		         totalAdminAdditions -
		         totalWithdrawals -
		         totalOwnerWithdrawals,

		     profit:
		         totalStakes +
		         totalAdminRemovals -
		         totalRewards -
		         totalOwnerWithdrawals,

	         transactions: visibleTransactions

	     });

} catch(err){

                                                                                                                                                                                                                                                                                                                                                                              console.error(err);

                                                                                                                                                                                                                                                                                                                                                                                       res.json({

                                                                                                                                                                                                                                                                                                                                                                                                   success:false,

                                                                                                                                                                                                                                                                                                                                                                                                                message:"Server error."

                                                                                                                                                                                                                                                                                                                                                                                                                       });

                                                                                                                                                                                                                                                                                                                                                                                                                          }

                                                                                                                                                                                                                                                                                                                                                                                                                            });
// LIFETIME FINANCIAL HISTORY
 router.get("/financialHistory", async (req,res)=>{

    try {

             const admin = await checkAdmin(req,res);

                   if(!admin) return;


                            const oneMonthAgo = new Date();

	    oneMonthAgo.setDate(
		        oneMonthAgo.getDate() - 30
	    );


	    const transactions = await OwnerTransaction.find({})
	        .sort({ createdAt: -1 });


	    const visibleTransactions = transactions.filter(
		        t =>
		        new Date(t.createdAt) >= oneMonthAgo &&
		        t.username !== admin.username
	    );
                                                             res.json({
                                                                         success:true,

                                                                                     totalTransactions: visibleTransactions.length,

								     transactions: visibleTransactions
                                                                                                         });


                                                                                                             } catch(err){

                                                                                                                    console.error(err);

                                                                                                                             res.json({

                                                                                                                                         success:false,
                                                                                                                                                    message:"Server error."

                                                                                                                                                             });

                                                                                                                                                                }

                                                                                                                                                                });

router.get("/businessAnalytics", async (req, res) => {

	    try{

		            const username = req.headers.username;

		            const admin = await User.findOne({ username });

		            if(!admin || !admin.isAdmin){

				                return res.json({
							                success:false,
							                message:"Unauthorized"
							            });

				            }


		            const transactions = await OwnerTransaction.find({})
		        .sort({ createdAt: -1 });

		    const users = await User.find();

		    const withdrawals = await Withdrawal.find({});
		    let totalDeposits = 0;
		    let totalWithdrawals = 0;
		    let totalStakes = 0;
		    let totalRewards = 0;
		    let totalOwnerWithdrawals = 0;
		    let totalAdminAdditions = 0;
		    let totalAdminRemovals = 0;
		    let totalIncome = 0;
		

		            const today = new Date();
		            today.setHours(0,0,0,0);

		            const week = new Date();
		            week.setDate(week.getDate()-7);

		            const month = new Date();
		            month.setMonth(month.getMonth()-1);

		            let todayIncome = 0;
		            let weekIncome = 0;
		            let monthIncome = 0;
let todayWithdrawals = 0
	let todayStakes = 0;
		    let todayRewards = 0;
		    let todayAdminAdditions = 0;
		    let todayAdminRemovals = 0;
		    let todayOwnerWithdrawals = 0;
		            let deposits = {};

		            transactions.forEach(t=>{

				        const date = new Date(t.createdAt);
				    const sameDay = date >= today;
				    if (t.type === "Deposit")
					        totalDeposits += t.amount;

				    if (t.type === "Withdrawal")
					        totalWithdrawals += t.amount;
				    if (
					        t.type === "Owner Withdrawal" &&
					        sameDay
				    ) {
					        todayOwnerWithdrawals += t.amount;
				    }
				    if (t.type === "Owner Withdrawal")
					        totalOwnerWithdrawals += t.amount;

				    if (
					        t.type === "Game Stake" ||
					        t.type === "Daily Challenge"
				    )
					        totalStakes += t.amount;
				    if (
					        t.type === "Deposit" ||
					        t.type === "Game Stake" ||
					        t.type === "Daily Challenge"
				    )
					        totalIncome += t.amount;

				    if (
					        t.type === "Reward" ||
					        t.type === "Game Reward" ||
					        t.type === "Daily Challenge Reward"
				    )
					        totalRewards += t.amount;

				    if (t.type === "Admin Coin Addition")
					        totalAdminAdditions += t.amount;

				    if (t.type === "Admin Coin Removal")
					        totalAdminRemovals += t.amount;

				        if(t.status === "Completed"){

						        if(date >= today){

								            if (
										        t.type === "Deposit" ||
										        t.type === "Game Stake" ||
										        t.type === "Daily Challenge"
									    ) {
										        todayIncome += t.amount;
									    }
								            if(
										                    t.type === "Withdrawal" ||
										                    t.description?.toLowerCase().includes("withdraw")
										                ){
										                    todayWithdrawals += t.amount;
										                }

				if (
							    t.type === "Game Stake" ||
							    t.type === "Daily Challenge"
				) {
				    todayStakes += t.amount;
				}

if (
	    t.type === "Reward" ||
	    t.type === "Game Reward" ||
	    t.type === "Daily Challenge Reward"
) {
	    todayRewards += t.amount;
}

if (t.type === "Admin Coin Addition") {
	    todayAdminAdditions += t.amount;
}

if (t.type === "Admin Coin Removal") {
	    todayAdminRemovals += t.amount;
}
							}

						        if (
								    date >= week &&
								    (
									            t.type === "Deposit" ||
									            t.type === "Game Stake" ||
									            t.type === "Daily Challenge"
									        )
							) {
								    weekIncome += t.amount;
							}

if (
	    date >= month &&
	    (
		            t.type === "Deposit" ||
		            t.type === "Game Stake" ||
		            t.type === "Daily Challenge"
		        )
) {
	    monthIncome += t.amount;
}

						        deposits[t.username] =
							            (deposits[t.username] || 0) + t.amount;

						    }

			    });withdrawals.forEach(w => {

				        const date = new Date(w.createdAt);

				        if (
						        date >= today &&
						        w.status === "Approved"
						    ) {
						        todayWithdrawals += w.amount;
						    }

			    });


		            let highestDepositor = "None";
		            let highestDeposit = 0;

		            Object.keys(deposits).forEach(name=>{

				                if(deposits[name] > highestDeposit){

							                highestDeposit = deposits[name];
							                highestDepositor = name;

							            }

				            });

		            const richestPlayer =
			                [...users].sort((a,b)=>b.coins-a.coins)[0];

		            const mostActive =
			                [...users].sort((a,b)=>b.gamesPlayed-a.gamesPlayed)[0];

		    

		    const availableCash =
			        totalDeposits +
			        totalStakes +
			        totalAdminAdditions -
			        totalWithdrawals -
			        totalOwnerWithdrawals;

		    const profit =
	    totalIncome -
	    totalRewards -
	    totalWithdrawals -
	    totalOwnerWithdrawals;
		          const todayProfit =
	    todayIncome -
	    todayRewards -
	    todayWithdrawals -
	    todayOwnerWithdrawals;
		    const lifetimeProfit = profit;

		    const profitMargin =
			    todayIncome > 0
		    ? ((todayProfit / todayIncome) * 100).toFixed(1)
		    : 0;
		    res.json({
			        success: true,
			        totalUsers: users.length,
			        todayIncome,
			        weekIncome,
			        monthIncome,
			        todayWithdrawals,
			        todayProfit,
			        profitMargin,

			        totalDeposits,
			        totalWithdrawals,
			        totalStakes,
			        totalRewards,
			        availableCash,
			        lifetimeProfit,

			        highestDepositor,
			        highestDeposit,
			        richestPlayer,
			        mostActive
		    });

		        }catch(err){

				        res.json({
						            success:false,
						            message:err.message
						        });

				    }

});
// GET ALL USERS
 router.get("/allUsers", async (req, res) => {

     try {

           const admin = await checkAdmin(req, res);

                     if (!admin) return;

                             const users = await User.find(
                                        {},
                                                  "username coins"
                                                             ).sort({ username: 1 });

                                                                     res.json({
                                                                                success: true,
                                                                                             users
                                                                                                    });

                                                                                                       } catch (err) {

                                                                                                                 res.json({
                                                                                                                            success: false,
                                                                                                                                        message: err.message
                                                                                                                                               });

                                                                                                                                                   }

                                                                                                                                                    });
router.get("/securityLog", async (req, res) => {

	    try {

		            const admin = await checkAdmin(req, res);

		            if (!admin) return;

		            const logs =
			                await SecurityLog.find()
		                .sort({ createdAt: -1 });

		            res.json({
				                success: true,
				                logs
				            });

		        } catch (err) {

				        console.error(err);

				        res.json({
						            success: false,
						            message: "Server error."
						        });

				    }

});
// DEBUG ADMIN USER
 router.get("/debugAdmin/:username", async (req, res) => {
    try {
             const User = require("../models/User");

                    const user = await User.findOne({
                               username: req.params.username
                                      }).lean();

                                                 if (!user) {
                                                             return res.json({
                                                                            success: false,
                                                                                             message: "User not found"
                                                                                                        });
                                                                                                                 }

                                                                                                                        res.json(user);

                                                                                                                            } catch (err) {
                                                                                                                                    console.error(err);
                                                                                                                                            res.json({
                                                                                                                                                       success: false,
                                                                                                                                                                    message: err.message
                                                                                                                                                                            });
                                                                                                                                                                               }
                                                                                                                                                                               });
// B2C Result Callback
 router.post("/b2c/result", async (req, res) => {

	     console.log("B2C RESULT:", JSON.stringify(req.body, null, 2));

	     try {

		             const result = req.body.Result;

		             if (result && result.ResultCode === 0) {

				         console.log("B2C PAYMENT SUCCESS");

				         const withdrawal = await Withdrawal.findOne({
						     conversationID: result.ConversationID
					 });

				         if (withdrawal) {

						         withdrawal.status = "Completed";
						         await withdrawal.save();

						         await Notification.create({
								             username: withdrawal.username,
								             title: "Withdrawal Completed",
								             message: `Your withdrawal of KSh ${withdrawal.amount} has been sent successfully.`,
								             read: false
								         });

						     }

			     } else {

				         console.log("B2C PAYMENT FAILED");

				         const withdrawal = await Withdrawal.findOne({
						         conversationID: result.ConversationID
						     });

				         if (withdrawal) {

						         withdrawal.status = "Failed";
						         await withdrawal.save();

						         console.log(
								             "Withdrawal marked as Failed. Waiting for admin retry or 48-hour refund."
								         );

						     }

			     }
		         } catch (err) {

				         console.error(err);

				     }

	     res.json({
		             ResultCode: 0,
		             ResultDesc: "Accepted"
		         });

 });

                            // B2C Timeout Callback
                            router.post("/b2c/timeout", async (req, res) => {

                                 console.log("B2C TIMEOUT:", JSON.stringify(req.body, null, 2));

                                    res.json({
                                            ResultCode: 0,
                                                    ResultDesc: "Accepted"
                                                        });

                                                         });
router.post("/changeAdminPassword", async (req, res) => {

	    try {

		            const admin = await checkAdmin(req, res);

		            if (!admin) return;

		            const {
				                currentPassword,
				                newPassword
				            } = req.body;

		            const bcrypt = require("bcryptjs");

		            const correct = await bcrypt.compare(
				                currentPassword,
				                admin.password
				            );

		            if (!correct) {

				        await SecurityLog.create({
						        username: admin.username,
						        event: "Wrong Admin Password",
						        description: "An incorrect current admin password was entered while attempting to change the admin password."
						    });

				        return res.json({
						        success: false,
						        message: "Current password is incorrect."
						    });

			    }

		            admin.password = await bcrypt.hash(
				                newPassword,
				                10
				            );

		            await admin.save();

		            await SecurityLog.create({
				                username: admin.username,
				                event: "Admin Password Changed",
				                description: "Administrator changed the admin password."
				            });

		            await AdminNotification.create({
				                title: "🔑 Admin Password Changed",
				                message: `${admin.username} changed the administrator password.`,
				                type: "security",
				                action: "admin"
				            });

		            res.json({
				                success: true,
				                message: "Admin password changed successfully."
				            });

		        } catch (err) {

				        console.error(err);

				        res.json({
						            success: false,
						            message: "Server error."
						        });

				    }

});
router.post("/changeSecurityPassword", async (req, res) => {

	    try {

		            const admin = await checkAdmin(req, res);

		            if (!admin) return;

		            const {
				                currentPassword,
				                newPassword
				            } = req.body;

		            const passwordOk = await bcrypt.compare(
				                currentPassword,
				                admin.securityPassword
				            );

		            if (!passwordOk) {

				        await SecurityLog.create({
						        username: admin.username,
						        event: "Wrong Security Password",
						        description: "An incorrect current security password was entered while attempting to change the security password."
						    });

				        return res.json({
						        success: false,
						        message: "Current security password is incorrect."
						    });

			    }

		            admin.securityPassword = await bcrypt.hash(
				                newPassword,
				                10
				            );

		            await admin.save();

		            await SecurityLog.create({
				                username: admin.username,
				                event: "Security Password Changed",
				                description: "Administrator changed the security password."
				            });

		            res.json({
				                success: true,
				                message: "Security password changed successfully."
				            });

		        } catch (err) {

				        console.error(err);

				        res.json({
						            success: false,
						            message: "Server error."
						        });

				    }

});
router.post("/resetProductionData", async (req, res) => {

	    try {

		            const admin = await checkAdmin(req, res);

		            if (!admin) return;

		            await User.deleteMany({
				                username: { $ne: "testuser" }
				            });

		            await Payment.deleteMany({});
		            await Withdrawal.deleteMany({});
		            await Notification.deleteMany({});
		            await AdminNotification.deleteMany({});
		            await OwnerTransaction.deleteMany({});
		            await OwnerWallet.deleteMany({});
		            await GameSession.deleteMany({});
		            await QuizResult.deleteMany({});
		            await SecurityLog.deleteMany({});

		            res.json({
				                success: true,
				                message: "Production data reset successfully."
				            });

		        } catch (err) {

				        console.error(err);

				        res.json({
						            success: false,
						            message: "Reset failed."
						        });

				    }

});
module.exports = router;
