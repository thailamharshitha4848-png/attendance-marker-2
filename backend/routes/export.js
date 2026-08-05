const express = require('express');
const router = express.Router();
const supabase = require('../config/supabase');

// GET /api/export?date=YYYY-MM-DD - Export CSV for date from Supabase
router.get('/', async (req, res) => {
  try {
    const date = req.query.date || new Date().toISOString().split('T')[0];

    // Fetch members and attendance logs in parallel
    const [membersRes, attendanceRes] = await Promise.all([
      supabase.from('members').select('*').order('created_at', { ascending: true }),
      supabase.from('attendance_logs').select('*').eq('date', date)
    ]);

    if (membersRes.error) throw membersRes.error;
    if (attendanceRes.error) throw attendanceRes.error;

    const members = membersRes.data || [];
    const dateLog = {};
    (attendanceRes.data || []).forEach(row => {
      dateLog[row.member_id] = row;
    });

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
  } catch (err) {
    console.error('Error generating CSV export from Supabase:', err.message);
    res.status(500).json({ error: 'Failed to generate CSV export', details: err.message });
  }
});

module.exports = router;
