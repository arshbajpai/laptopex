const { google } = require('googleapis');
const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_ADS_CLIENT_ID,
  process.env.GOOGLE_ADS_CLIENT_SECRET,
  'https://www.laptopex.com/api/google-ads/callback'
);
const url = oauth2Client.generateAuthUrl({
  access_type: 'offline',
  scope: [
    'https://www.googleapis.com/auth/datamanager',
    'https://www.googleapis.com/auth/adwords'
  ],
  prompt: 'consent'
});
console.log('Auth URL:', url);
