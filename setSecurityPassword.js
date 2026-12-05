require("dotenv").config();

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const User = require("./models/User");

mongoose.connect(process.env.MONGODB_URI);

async function run() {

	    try {

		            const admin = await User.findOne({ isAdmin: true });

		            if (!admin) {
				                console.log("No admin user found.");
				                process.exit();
				            }

		            admin.securityPassword = await bcrypt.hash(
				                "JoramZeri@2026Karumia.",
				                10
				            );

		            await admin.save();

		            console.log("Security password initialized successfully.");

		            process.exit();

		        } catch (err) {

				        console.error(err);

				        process.exit();

				    }

}

run();
