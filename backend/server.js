require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const nodemailer = require('nodemailer');
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3001;

// =============================================
// MIDDLEWARE SETUP
// =============================================

app.use(helmet());

// Updated CORS to be more flexible for local testing
app.use(cors({
    origin: '*', 
    credentials: true
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static('uploads'));

// Rate limiting - Global
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    message: 'Too many requests from this IP'
});
app.use('/api/', limiter);

// =============================================
// DATABASE SETUP (MONGODB)
// =============================================

const connectDB = async () => {
    try {
        const uri = process.env.MONGODB_URI;
        if (!uri) {
            throw new Error("MONGODB_URI is not defined in your .env file");
        }
        
        const conn = await mongoose.connect(uri);
        console.log(`📊 MongoDB Connected: ${conn.connection.host}`);
    } catch (error) {
        console.error(`❌ MongoDB Connection Error: ${error.message}`);
    }
};

connectDB();

// Schema for Contact
const contactSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    company: { type: String, trim: true },
    message: { type: String, required: true, trim: true },
    status: { type: String, enum: ['new', 'read', 'replied'], default: 'new' },
    createdAt: { type: Date, default: Date.now }
});

const Contact = mongoose.model('Contact', contactSchema);

// =============================================
// EMAIL SETUP (NODEMAILER)
// =============================================

const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: process.env.SMTP_PORT || 587,
    secure: false, 
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
    }
});

// Verify mail connection on start
transporter.verify(function (error, success) {
  if (error) {
    console.log("❌ Mail server error:", error);
  } else {
    console.log("✅ Mail server is ready to take our messages");
  }
});

// =============================================
// API ROUTES
// =============================================

app.get('/api/health', (req, res) => {
    res.json({ 
        status: 'OK', 
        database: mongoose.connection.readyState === 1 ? 'Connected' : 'Disconnected'
    });
});

app.post('/api/contact', async (req, res) => {
    console.log("📩 NEW REQUEST RECEIVED!");
    console.log("Data:", req.body);

    try {
        const { name, email, company, message } = req.body;
        
        if (!name || !email || !message) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        // 1. Save to Database
        const contact = new Contact({ name, email, company, message });
        const savedContact = await contact.save();
        console.log("💾 Saved to MongoDB successfully");

        // 2. Send Email
        const mailOptions = {
            from: process.env.SMTP_USER,
            to: process.env.ADMIN_EMAIL,
            subject: '🌟 New Portfolio Contact',
            html: `
                <h3>New Message from ${name}</h3>
                <p><strong>Email:</strong> ${email}</p>
                <p><strong>Message:</strong> ${message}</p>
            `
        };

        await transporter.sendMail(mailOptions);
        console.log("📧 Email sent successfully");

        res.status(200).json({ message: 'Success' });
    } catch (error) {
        console.error('Contact form error:', error);
        res.status(500).json({ error: 'Internal server error', details: error.message });
    }
});

// =============================================
// SERVER STARTUP
// =============================================

app.listen(PORT, () => {
    console.log(`🚀 Portfolio backend server running on port ${PORT}`);
});