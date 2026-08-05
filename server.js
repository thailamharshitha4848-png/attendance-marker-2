const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// File paths
const DATA_DIR = path.join(__dirname, 'data');
const MEMBERS_FILE = path.join(DATA_DIR, 'members.json');
const ATTENDANCE_FILE = path.join(DATA_DIR, 'attendance.json');

// Ensure data directory and files exist
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function readJSON(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, JSON.stringify(fallback, null, 2));
      return fallback;
    }
    const content = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(content || JSON.stringify(fallback));
  } catch (err) {
    console.error(`Error reading ${filePath}:`, err);
    return fallback;
  }
}

function writeJSON(filePath, data) {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error(`Error writing ${filePath}:`, err);
    return false;
  }
}

// REST API Endpoints

// GET /api/members - Get all members
app.get('/api/members', (req, res) => {
  const members = readJSON(MEMBERS_FILE, []);
  res.json(members);
});

// POST /api/members - Add new member
app.post('/api/members', (req, res) => {
  const { name, role, department } = req.body;
  if (!name) {
    return res.status(400).json({ error: 'Name is required' });
  }

  const members = readJSON(MEMBERS_FILE, []);
  const id = `MEM-${100 + members.length + 1}`;
  
  // Calculate initials for avatar
  const parts = name.trim().split(' ');
  const avatar = parts.length > 1 
    ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
    : parts[0].substring(0, 2).toUpperCase();

  const newMember = {
    id,
    name: name.trim(),
    role: role?.trim() || 'Team Member',
    department: department?.trim() || 'General',
    avatar
  };

  members.push(newMember);
  writeJSON(MEMBERS_FILE, members);
  res.status(201).json(newMember);
});

// DELETE /api/members/:id - Delete a member
app.delete('/api/members/:id', (req, res) => {
  const { id } = req.params;
  let members = readJSON(MEMBERS_FILE, []);
  const initialLength = members.length;
  members = members.filter(m => m.id !== id);

  if (members.length === initialLength) {
    return res.status(404).json({ error: 'Member not found' });
  }

  writeJSON(MEMBERS_FILE, members);
  res.json({ message: 'Member deleted successfully' });
});

// GET /api/attendance?date=YYYY-MM-DD - Get attendance for a date
app.get('/api/attendance', (req, res) => {
  const date = req.query.date || new Date().toISOString().split('T')[0];
  const allAttendance = readJSON(ATTENDANCE_FILE, {});
  const dateLog = allAttendance[date] || {};
  res.json({ date, records: dateLog });
});

// POST /api/attendance - Save/Update attendance for single member
app.post('/api/attendance', (req, res) => {
  const { memberId, date, status } = req.body;
  
  if (!memberId || !date || !['present', 'absent', 'late', 'unmarked'].includes(status)) {
    return res.status(400).json({ error: 'Invalid parameters provided' });
  }

  const allAttendance = readJSON(ATTENDANCE_FILE, {});
  if (!allAttendance[date]) {
    allAttendance[date] = {};
  }

  const timestamp = new Date().toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });

  if (status === 'unmarked') {
    delete allAttendance[date][memberId];
  } else {
    allAttendance[date][memberId] = { status, timestamp };
  }

  writeJSON(ATTENDANCE_FILE, allAttendance);
  res.json({ success: true, date, memberId, record: allAttendance[date][memberId] || null });
});

// POST /api/attendance/bulk - Bulk update attendance for a date
app.post('/api/attendance/bulk', (req, res) => {
  const { date, status, memberIds } = req.body;
  
  if (!date || !['present', 'absent', 'late', 'unmarked'].includes(status)) {
    return res.status(400).json({ error: 'Invalid parameters' });
  }

  const members = readJSON(MEMBERS_FILE, []);
  const targetIds = memberIds || members.map(m => m.id);

  const allAttendance = readJSON(ATTENDANCE_FILE, {});
  if (!allAttendance[date]) {
    allAttendance[date] = {};
  }

  const timestamp = new Date().toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });

  targetIds.forEach(id => {
    if (status === 'unmarked') {
      delete allAttendance[date][id];
    } else {
      allAttendance[date][id] = { status, timestamp };
    }
  });

  writeJSON(ATTENDANCE_FILE, allAttendance);
  res.json({ success: true, date, count: targetIds.length, records: allAttendance[date] });
});

// GET /api/export - Export CSV for date
app.get('/api/export', (req, res) => {
  const date = req.query.date || new Date().toISOString().split('T')[0];
  const members = readJSON(MEMBERS_FILE, []);
  const allAttendance = readJSON(ATTENDANCE_FILE, {});
  const dateLog = allAttendance[date] || {};

  let csvContent = 'Member ID,Full Name,Role,Department,Status,Time Marked\n';

  members.forEach(member => {
    const record = dateLog[member.id];
    const status = record ? record.status.toUpperCase() : 'UNMARKED';
    const time = record ? record.timestamp : 'N/A';
    
    csvContent += `"${member.id}","${member.name}","${member.role}","${member.department}","${status}","${time}"\n`;
  });

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="QuickCheck_Attendance_${date}.csv"`);
  res.status(200).send(csvContent);
});

// Fallback route to serve frontend app
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`⚡ QuickCheck Attendance App running on http://localhost:${PORT}`);
});
