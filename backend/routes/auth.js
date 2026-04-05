const express = require('express');
const router = express.Router();
const User = require('../models/User');
const { protect, generateTokens, verifyRefreshToken } = require('../middleware/auth');
const { verifyGoogleToken } = require('../config/passport');

// POST /api/auth/register
router.post('/register', async (req, res) => {
    try {
        const { name, email, password, phone, college, year } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({
                success: false,
                message: 'Name, email and password are required'
            });
        }

        if (password.length < 6) {
            return res.status(400).json({
                success: false,
                message: 'Password must be at least 6 characters'
            });
        }

        const existingUser = await User.findOne({ email: email.toLowerCase() });
        if (existingUser) {
            return res.status(400).json({
                success: false,
                message: 'An account with this email already exists'
            });
        }

        const user = new User({
            name,
            email: email.toLowerCase(),
            password,
            phone: phone || '',
            college: college || '',
            year: year || '',
            authProvider: 'local'
        });

        await user.save();

        const { accessToken, refreshToken } = generateTokens(user._id, user.email, user.role);

        user.refreshToken = refreshToken;
        user.lastLogin = new Date();
        await user.save();

        res.status(201).json({
            success: true,
            message: 'Account created successfully',
            token: accessToken,
            refreshToken,
            user: user.toPublicJSON()
        });

    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error during registration'
        });
    }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: 'Email and password are required'
            });
        }

        const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
        if (!user) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        if (user.authProvider === 'google' && !user.password) {
            return res.status(401).json({
                success: false,
                message: 'This account uses Google Sign-In. Please login with Google.'
            });
        }

        const isMatch = await user.comparePassword(password);
        if (!isMatch) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        if (!user.isActive) {
            return res.status(401).json({
                success: false,
                message: 'Your account has been deactivated. Contact admin.'
            });
        }

        const { accessToken, refreshToken } = generateTokens(user._id, user.email, user.role);

        user.refreshToken = refreshToken;
        user.lastLogin = new Date();
        await user.save();

        res.json({
            success: true,
            message: 'Login successful',
            token: accessToken,
            refreshToken,
            user: user.toPublicJSON()
        });

    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error during login'
        });
    }
});

// POST /api/auth/google
router.post('/google', async (req, res) => {
    try {
        const { credential, googleUser: directGoogleUser } = req.body;

        if (!credential) {
            return res.status(400).json({
                success: false,
                message: 'Google credential is required'
            });
        }

        let googleUser;

        if (directGoogleUser && directGoogleUser.email && directGoogleUser.googleId) {
            // Access token flow: verify the token with Google before trusting user data
            try {
                const tokenInfoRes = await fetch(
                    `https://www.googleapis.com/oauth2/v3/userinfo`,
                    { headers: { 'Authorization': `Bearer ${credential}` } }
                );
                const tokenInfo = await tokenInfoRes.json();

                if (!tokenInfo.email || tokenInfo.email !== directGoogleUser.email) {
                    return res.status(401).json({
                        success: false,
                        message: 'Google token verification failed'
                    });
                }

                // Use verified data from Google, not client-supplied data
                googleUser = {
                    googleId: tokenInfo.sub,
                    email: tokenInfo.email,
                    name: tokenInfo.name,
                    profilePicture: tokenInfo.picture
                };
            } catch (verifyError) {
                console.error('Google access token verification failed:', verifyError.message);
                return res.status(401).json({
                    success: false,
                    message: 'Google token verification failed'
                });
            }
        } else {
            // ID token flow (One Tap): verify with google-auth-library
            googleUser = await verifyGoogleToken(credential);
        }

        if (!googleUser) {
            return res.status(401).json({
                success: false,
                message: 'Invalid Google token'
            });
        }

        let user = await User.findOne({
            $or: [
                { googleId: googleUser.googleId },
                { email: googleUser.email }
            ]
        });

        if (user) {
            if (!user.googleId) {
                user.googleId = googleUser.googleId;
                user.authProvider = 'google';
            }
            if (googleUser.profilePicture && !user.profilePicture) {
                user.profilePicture = googleUser.profilePicture;
            }
        } else {
            user = new User({
                name: googleUser.name,
                email: googleUser.email,
                googleId: googleUser.googleId,
                profilePicture: googleUser.profilePicture || '',
                authProvider: 'google',
                isActive: true
            });
        }

        const { accessToken, refreshToken } = generateTokens(user._id, user.email, user.role);
        user.refreshToken = refreshToken;
        user.lastLogin = new Date();
        await user.save();

        res.json({
            success: true,
            message: 'Google login successful',
            token: accessToken,
            refreshToken,
            user: user.toPublicJSON()
        });

    } catch (error) {
        console.error('Google auth error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error during Google authentication'
        });
    }
});

// POST /api/auth/refresh
router.post('/refresh', async (req, res) => {
    try {
        const { refreshToken } = req.body;

        if (!refreshToken) {
            return res.status(400).json({
                success: false,
                message: 'Refresh token is required'
            });
        }

        const decoded = verifyRefreshToken(refreshToken);
        if (!decoded) {
            return res.status(401).json({
                success: false,
                message: 'Invalid or expired refresh token'
            });
        }

        const user = await User.findById(decoded.userId).select('+refreshToken');
        if (!user || user.refreshToken !== refreshToken) {
            return res.status(401).json({
                success: false,
                message: 'Invalid refresh token'
            });
        }

        const tokens = generateTokens(user._id, user.email, user.role);
        user.refreshToken = tokens.refreshToken;
        await user.save();

        res.json({
            success: true,
            token: tokens.accessToken,
            refreshToken: tokens.refreshToken
        });

    } catch (error) {
        console.error('Token refresh error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error during token refresh'
        });
    }
});

// GET /api/auth/me
router.get('/me', protect, async (req, res) => {
    try {
        const user = await User.findById(req.user._id);
        res.json({
            success: true,
            user: user.toPublicJSON()
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

// POST /api/auth/logout
router.post('/logout', protect, async (req, res) => {
    try {
        req.user.refreshToken = null;
        await req.user.save();
        res.json({
            success: true,
            message: 'Logged out successfully'
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Server error during logout'
        });
    }
});

module.exports = router;
