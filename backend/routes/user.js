const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const User = require('../models/User');
const { protect } = require('../middleware/auth');

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const dest = file.fieldname === 'profilePicture'
            ? path.join(__dirname, '../../uploads/profiles')
            : path.join(__dirname, '../../uploads/certificates');
        cb(null, dest);
    },
    filename: (req, file, cb) => {
        const uniqueName = `${Date.now()}-${Math.round(Math.random() * 1E9)}${path.extname(file.originalname)}`;
        cb(null, uniqueName);
    }
});

const fileFilter = (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|pdf|webp/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    if (extname && mimetype) {
        cb(null, true);
    } else {
        cb(new Error('Only images and PDFs are allowed'), false);
    }
};

const upload = multer({
    storage,
    fileFilter,
    limits: { fileSize: 5 * 1024 * 1024 }
});

// GET /api/users/profile
router.get('/profile', protect, async (req, res) => {
    try {
        const user = await User.findById(req.user._id);
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }
        res.json({ success: true, user: user.toPublicJSON() });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// PUT /api/users/profile
router.put('/profile', protect, upload.single('profilePicture'), async (req, res) => {
    try {
        const { name, phone, college, year, bio } = req.body;
        const updateData = {};

        if (name) updateData.name = name;
        if (phone !== undefined) updateData.phone = phone;
        if (college !== undefined) updateData.college = college;
        if (year !== undefined) updateData.year = year;
        if (bio !== undefined) updateData.bio = bio;
        if (req.file) {
            updateData.profilePicture = `/uploads/profiles/${req.file.filename}`;
        }

        const user = await User.findByIdAndUpdate(
            req.user._id,
            { $set: updateData },
            { new: true, runValidators: true }
        );

        res.json({
            success: true,
            message: 'Profile updated successfully',
            user: user.toPublicJSON()
        });
    } catch (error) {
        console.error('Profile update error:', error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// POST /api/users/certificates
router.post('/certificates', protect, upload.single('certificate'), async (req, res) => {
    try {
        const { certificateName, description } = req.body;

        if (!certificateName) {
            return res.status(400).json({
                success: false,
                message: 'Certificate name is required'
            });
        }

        const newCertificate = {
            certificateName,
            description: description || '',
            filePath: req.file ? `/uploads/certificates/${req.file.filename}` : '',
            fileUrl: req.file ? `/uploads/certificates/${req.file.filename}` : ''
        };

        const user = await User.findById(req.user._id);
        user.certificates.push(newCertificate);
        await user.save();

        const addedCert = user.certificates[user.certificates.length - 1];

        res.status(201).json({
            success: true,
            message: 'Certificate added successfully',
            certificate: addedCert
        });
    } catch (error) {
        console.error('Certificate add error:', error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// GET /api/users/certificates
router.get('/certificates', protect, async (req, res) => {
    try {
        const user = await User.findById(req.user._id);
        res.json({ success: true, certificates: user.certificates });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// DELETE /api/users/certificates/:certId
router.delete('/certificates/:certId', protect, async (req, res) => {
    try {
        const user = await User.findById(req.user._id);
        user.certificates = user.certificates.filter(
            cert => cert._id.toString() !== req.params.certId
        );
        await user.save();

        res.json({
            success: true,
            message: 'Certificate deleted successfully'
        });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// POST /api/users/form-submit
router.post('/form-submit', protect, async (req, res) => {
    try {
        const { formType, formData } = req.body;

        if (!formType) {
            return res.status(400).json({
                success: false,
                message: 'Form type is required'
            });
        }

        const user = await User.findById(req.user._id);
        user.formSubmissions.push({ formType, formData });
        await user.save();

        const submission = user.formSubmissions[user.formSubmissions.length - 1];

        res.status(201).json({
            success: true,
            message: 'Form submitted successfully',
            submission
        });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// GET /api/users/form-submissions
router.get('/form-submissions', protect, async (req, res) => {
    try {
        const user = await User.findById(req.user._id);
        res.json({ success: true, submissions: user.formSubmissions });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// PUT /api/users/change-password
router.put('/change-password', protect, async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;

        if (!newPassword || newPassword.length < 6) {
            return res.status(400).json({
                success: false,
                message: 'New password must be at least 6 characters'
            });
        }

        const user = await User.findById(req.user._id).select('+password');

        if (user.password) {
            if (!currentPassword) {
                return res.status(400).json({
                    success: false,
                    message: 'Current password is required'
                });
            }
            const isMatch = await user.comparePassword(currentPassword);
            if (!isMatch) {
                return res.status(401).json({
                    success: false,
                    message: 'Current password is incorrect'
                });
            }
        }

        user.password = newPassword;
        await user.save();

        res.json({
            success: true,
            message: 'Password changed successfully'
        });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

module.exports = router;
