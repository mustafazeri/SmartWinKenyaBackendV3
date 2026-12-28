const Withdrawal = require("../models/Withdrawal");
const User = require("../models/User");
const Notification = require("../models/Notification");

async function refundExpiredWithdrawals() {

	    try {

		            const withdrawals = await Withdrawal.find({
				                status: { $in: ["Processing", "Failed"] },
				                createdAt: {
							                $lte: new Date(Date.now() - 48 * 60 * 60 * 1000)
							            }
				            });

		            for (const withdrawal of withdrawals) {

				                const user = await User.findOne({
							                username: withdrawal.username
							            });

				                if (!user) continue;

				                user.coins += withdrawal.coins;
				                await user.save();

				                withdrawal.status = "Refunded";
				                await withdrawal.save();

				                await Notification.create({
							                username: withdrawal.username,
							                title: "Withdrawal Refunded",
							                message:
							                    "Your withdrawal could not be completed within 48 hours. Your coins have been returned to your wallet. You may submit a new withdrawal request at any time.",
							                read: false
							            });

				                console.log(
							                `✅ Refunded ${withdrawal.coins} coins to ${withdrawal.username}`
							            );
				            }

		        } catch (err) {

				        console.error(
						            "Withdrawal refund service error:",
						            err
						        );

				    }

}

module.exports = refundExpiredWithdrawals;
