const express = require('express');
const router = express.Router();
const supabase = require('../config/supabase');

// GET /api/members - Fetch all roster members from Supabase
router.get('/', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('members')
      .select('*')
      .order('created_at', { ascending: true });

    if (error) throw error;
    res.json(data || []);
  } catch (err) {
    console.error('Error fetching members from Supabase:', err.message);
    res.status(500).json({ error: 'Failed to fetch members', details: err.message });
  }
});

// POST /api/members - Create a new member in Supabase
router.post('/', async (req, res) => {
  try {
    const { name, role, department } = req.body;
    if (!name) {
      return res.status(400).json({ error: 'Name is required' });
    }

    // Get current member count for ID generation
    const { count } = await supabase.from('members').select('*', { count: 'exact', head: true });
    const id = `MEM-${100 + (count || 0) + 1}`;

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

    const { data, error } = await supabase
      .from('members')
      .insert([newMember])
      .select()
      .single();

    if (error) throw error;
    res.status(201).json(data);
  } catch (err) {
    console.error('Error creating member in Supabase:', err.message);
    res.status(500).json({ error: 'Failed to create member', details: err.message });
  }
});

// DELETE /api/members/:id - Remove member from Supabase
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { error } = await supabase
      .from('members')
      .delete()
      .eq('id', id);

    if (error) throw error;
    res.json({ message: 'Member deleted successfully' });
  } catch (err) {
    console.error('Error deleting member from Supabase:', err.message);
    res.status(500).json({ error: 'Failed to delete member', details: err.message });
  }
});

module.exports = router;
