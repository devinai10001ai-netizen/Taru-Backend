const { OAuth2Client } = require('google-auth-library');

const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const verifyGoogleToken = async (token) => {
    try {
        const ticket = await client.verifyIdToken({
            idToken: token,
            audience: process.env.GOOGLE_CLIENT_ID,
        });
        const payload = ticket.getPayload();
        return {
            googleId: payload.sub,
            email: payload.email,
            name: payload.name,
            profilePicture: payload.picture,
            emailVerified: payload.email_verified,
        };
    } catch (error) {
        console.error('Google token verification failed:', error.message);
        return null;
    }
};

module.exports = { verifyGoogleToken };
