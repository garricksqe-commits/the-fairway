import express from 'express';
import { google } from 'googleapis';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

// __dirname is not available in ES modules — recreate it
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: '.env.local' });
dotenv.config({ path: '.env' });

const app = express();
app.use(express.json());

// In production (Railway) use PORT env var; locally default to 3001
const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3001;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const SPREADSHEET_ID = process.env.GOOGLE_SHEETS_ID || '1i_phsrTqKsup5RxnhaDW_X9hJhIHCXZb_OB9U3XEm-Q';
const CREDENTIALS_PATH = process.env.GOOGLE_CREDENTIALS_PATH
  ? path.resolve(process.env.GOOGLE_CREDENTIALS_PATH)
  : path.resolve(__dirname, 'google-credentials.json');

// Google Sheet column layout (0-indexed):
// A(0)=Booking Date, B(1)=Auto-Trigger, C(2)=From Time, D(3)=To Time,
// E(4)=Tee, F(5)=Player 1, G(6)=Player 2, H(7)=Player 3, I(8)=Player 4

async function getSheetsClient() {
  // Production: credentials supplied as a JSON string in GOOGLE_CREDENTIALS_JSON env var
  // Development: credentials read from the local file at CREDENTIALS_PATH
  if (process.env.GOOGLE_CREDENTIALS_JSON) {
    const credentials = JSON.parse(process.env.GOOGLE_CREDENTIALS_JSON);
    const auth = new google.auth.GoogleAuth({
      credentials,
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
    const authClient = await auth.getClient();
    return google.sheets({ version: 'v4', auth: authClient as any });
  }

  const auth = new google.auth.GoogleAuth({
    keyFile: CREDENTIALS_PATH,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  const authClient = await auth.getClient();
  return google.sheets({ version: 'v4', auth: authClient as any });
}

interface SubmitBookingRequest {
  dateISO: string;
  date: string;
  startTime: string;
  endTime: string;
  tee: string;
  players: { name: string; mobile?: string }[];
}

// POST /api/submit-booking
app.post('/api/submit-booking', async (req, res) => {
  const { dateISO, date, startTime, endTime, tee, players } = req.body as SubmitBookingRequest;

  if (!dateISO || !players || players.length === 0) {
    return res.status(400).json({ success: false, error: 'Missing required fields' });
  }

  try {
    const sheets = await getSheetsClient();

    // Read all data rows with unformatted values to get raw date serials
    const readResponse = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: 'Bookings!A4:I',
      valueRenderOption: 'FORMATTED_VALUE',
    });

    const rows = readResponse.data.values || [];

    // Find row matching the booking date
    const targetDate = new Date(dateISO + 'T00:00:00Z');
    const targetDay = targetDate.getUTCDate();
    const targetMonth = targetDate.getUTCMonth();
    const targetYear = targetDate.getUTCFullYear();

    // Auto-trigger = booking date − 8 days − 5.25 hours  (i.e. 8 days & 5h15m before midnight of booking date)
    const pad = (n: number) => n.toString().padStart(2, '0');
    const triggerMs = targetDate.getTime() - (8 * 24 * 60 * 60 * 1000) - (5.25 * 60 * 60 * 1000);
    const triggerDate = new Date(triggerMs);
    const triggerFormatted = `${pad(triggerDate.getUTCMonth() + 1)}/${pad(triggerDate.getUTCDate())}/${triggerDate.getUTCFullYear()} ${pad(triggerDate.getUTCHours())}:${pad(triggerDate.getUTCMinutes())}:00`;

    let matchedSheetRow: number | null = null;
    for (let i = 0; i < rows.length; i++) {
      const cellA = rows[i][0];
      if (!cellA) continue;
      const rowDate = new Date(cellA);
      if (!isNaN(rowDate.getTime())) {
        if (rowDate.getDate() === targetDay &&
            rowDate.getMonth() === targetMonth &&
            rowDate.getFullYear() === targetYear) {
          matchedSheetRow = i + 4; // data starts at sheet row 4
          break;
        }
      }
    }

    // Column layout: C=From Time, D=To Time, E=Tee, G=Player2, H=Player3, I=Player4
    const player2 = players[0]?.name || '';
    const player3 = players[1]?.name || '';
    const player4 = players[2]?.name || '';

    if (matchedSheetRow !== null) {
      await sheets.spreadsheets.values.batchUpdate({
        spreadsheetId: SPREADSHEET_ID,
        requestBody: {
          valueInputOption: 'USER_ENTERED',
          data: [
            // Auto-trigger date (column B)
            {
              range: `Bookings!B${matchedSheetRow}`,
              values: [[triggerFormatted]],
            },
            // From Time, To Time, Tee (columns C, D, E)
            {
              range: `Bookings!C${matchedSheetRow}:E${matchedSheetRow}`,
              values: [[startTime, endTime, tee]],
            },
            // Player 2, 3, 4 (columns G, H, I)
            {
              range: `Bookings!G${matchedSheetRow}:I${matchedSheetRow}`,
              values: [[player2, player3, player4]],
            },
            // Status = Pending (column J)
            {
              range: `Bookings!J${matchedSheetRow}`,
              values: [['Pending']],
            },
          ],
        },
      });
    } else {
      // Append new row: A=Date, B=AutoTrigger, C=FromTime, D=ToTime, E=Tee, F=Player1, G=Player2, H=Player3, I=Player4, J=Status
      await sheets.spreadsheets.values.append({
        spreadsheetId: SPREADSHEET_ID,
        range: 'Bookings!A:J',
        valueInputOption: 'USER_ENTERED',
        insertDataOption: 'INSERT_ROWS',
        requestBody: {
          values: [[dateISO, triggerFormatted, startTime, endTime, tee, 'Glen Larsen (Me)', player2, player3, player4, 'Pending']],
        },
      });
    }

    console.log(`✅ Booking submitted for ${date} (${dateISO})`);
    res.json({ success: true, message: `Booking for ${date} saved to Google Sheets!` });
  } catch (err: any) {
    console.error('Error writing to Google Sheets:', err);
    res.status(500).json({ success: false, error: err.message || 'Failed to write to Google Sheets' });
  }
});

// GET /api/future-bookings — return all upcoming bookings with a valid future date
app.get('/api/future-bookings', async (req, res) => {
  try {
    const sheets = await getSheetsClient();

    const readResponse = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: 'Bookings!A4:L',
      valueRenderOption: 'FORMATTED_VALUE',
    });

    const rows = readResponse.data.values || [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const pending = rows
      .filter(row => {
        const cellA = row[0];
        if (!cellA || cellA.toString().trim() === '') return false;
        const d = new Date(cellA);
        // Must be a valid date and not a junk 1899 date
        return !isNaN(d.getTime()) && d.getFullYear() > 1990 && d >= today;
      })
      .map(row => ({
        date: row[0] || '',
        triggerDate: row[1] || '',
        fromTime: row[2] || '',
        toTime: row[3] || '',
        tee: row[4] || '',
        player1: row[5] || '',
        player2: row[6] || '',
        player3: row[7] || '',
        player4: row[8] || '',
        status: row[9] || '',
        teeTimeBooked: row[10] || '',
        notes: row[11] || '',
      }));

    res.json({ success: true, bookings: pending });
  } catch (err: any) {
    console.error('Error reading future bookings:', err);
    res.status(500).json({ success: false, error: err.message || 'Failed to read bookings' });
  }
});

// DELETE /api/delete-booking — removes the row matching the given date string
app.delete('/api/delete-booking', async (req, res) => {
  const { date } = req.body as { date: string };

  if (!date) {
    return res.status(400).json({ success: false, error: 'Missing date' });
  }

  try {
    const sheets = await getSheetsClient();

    // Read column A to find the matching row
    const readResponse = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: 'Bookings!A4:A',
      valueRenderOption: 'FORMATTED_VALUE',
    });

    const rows = readResponse.data.values || [];
    let matchedRowIndex: number | null = null; // 0-indexed for the Sheets API

    for (let i = 0; i < rows.length; i++) {
      if ((rows[i][0] || '').toString().trim() === date.trim()) {
        matchedRowIndex = i + 3; // row 4 in the sheet = index 3 (0-indexed)
        break;
      }
    }

    if (matchedRowIndex === null) {
      return res.status(404).json({ success: false, error: 'Booking not found in sheet' });
    }

    // Look up the numeric sheetId for the "Bookings" tab
    const meta = await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID });
    const sheetMeta = meta.data.sheets?.find(s => s.properties?.title === 'Bookings');
    const sheetId = sheetMeta?.properties?.sheetId ?? 0;

    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: SPREADSHEET_ID,
      requestBody: {
        requests: [{
          deleteDimension: {
            range: {
              sheetId,
              dimension: 'ROWS',
              startIndex: matchedRowIndex,
              endIndex: matchedRowIndex + 1,
            },
          },
        }],
      },
    });

    console.log(`🗑️  Deleted booking row for "${date}"`);
    res.json({ success: true, message: `Booking for ${date} deleted` });
  } catch (err: any) {
    console.error('Error deleting booking:', err);
    res.status(500).json({ success: false, error: err.message || 'Failed to delete booking' });
  }
});

// In production, serve the Vite-built frontend from the dist/ folder.
// All non-API routes fall through to index.html (SPA routing).
if (IS_PRODUCTION) {
  const distPath = path.join(__dirname, 'dist');
  app.use(express.static(distPath));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`\n🏌️  Fairway API server running on http://localhost:${PORT}`);
  if (IS_PRODUCTION) {
    console.log(`🌐  Serving built frontend from dist/`);
  }
  console.log(`📊  Google Sheet ID: ${SPREADSHEET_ID}`);
  console.log(`🔑  Credentials: ${IS_PRODUCTION ? 'from GOOGLE_CREDENTIALS_JSON env var' : CREDENTIALS_PATH}\n`);
});
