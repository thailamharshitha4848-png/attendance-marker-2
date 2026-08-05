const express = require('express');
const router = express.Router();
const supabase = require('../config/supabase');

// GET /api/attendance?date=YYYY-MM-DD - Get attendance logs for date
router.get('/', async (req, res) => {
  try {
    const date = req.query.date || new Date().toISOString().split('T')[0];
    
    const { data, error } = await supabase
      .from('attendance_logs')
      .select('*')
      .eq('date', date);

    if (error) throw error;

    // Transform array into { [member_id]: { status, timestamp } } object
    const records = {};
    (data || []).forEach(row => {
      records[row.member_id] = {
        status: row.status,
        timestamp: row.timestamp
      };
    });

    res.json({ date, records });
  } catch (err) {
    console.error('Error fetching attendance from Supabase:', err.message);
    res.status(500).json({ error: 'Failed to fetch attendance', details: err.message });
  }
});

// POST /api/attendance - Save/Update attendance for single member
router.post('/', async (req, res) => {
  try {
    const { memberId, date, status } = req.body;
    if (!memberId || !date || !['present', 'absent', 'late', 'unmarked'].includes(status)) {
      return res.status(400).json({ error: 'Invalid parameters' });
    }

    if (status === 'unmarked') {
      const { error } = await supabase
        .from('attendance_logs')
        .delete()
        .eq('member_id', memberId)
        .eq('date', date);

      if (error) throw error;
      return res.json({ success: true, memberId, status: 'unmarked' });
    }

    const timestamp = new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });

    const { data, error } = await supabase
      .from('attendance_logs')
      .upsert({
        member_id: memberId,
        date,
        status,
        timestamp
      }, { onConflict: 'member_id, date' })
      .select()
      .single();

    if (error) throw error;
    res.json({ success: true, record: data });
  } catch (err) {
    console.error('Error updating attendance in Supabase:', err.message);
    res.status(500).json({ error: 'Failed to save attendance record', details: err.message });
  }
});

// POST /api/attendance/bulk - Bulk update attendance for date
router.post('/bulk', async (req, res) => {
  try {
    const { date, status, memberIds } = req.body;
    if (!date || !['present', 'absent', 'late', 'unmarked'].includes(status)) {
      return res.status(400).json({ error: 'Invalid parameters' });
    }

    if (status === 'unmarked') {
      const { error } = await supabase
        .from('attendance_logs')
        .delete()
        .eq('date', date);

      if (error) throw error;
      return res.json({ success: true, message: 'All logs cleared for date' });
    }

    const timestamp = new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });

    const upsertRows = (memberIds || []).map(memberId => ({
      member_id: memberId,
      date,
      status,
      timestamp
    }));

    const { data, error } = await supabase
      .from('attendance_logs')
      .upsert(upsertRows, { onConflict: 'member_id, date' })
      .select();

    if (error) throw error;
    res.json({ success: true, count: data?.length || 0 });
  } catch (err) {
    console.error('Error bulk updating attendance in Supabase:', err.message);
    res.status(500).json({ error: 'Failed to bulk update attendance', details: err.message });
  }
});

module.exports = router;
