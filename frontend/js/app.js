/**
 * QuickCheck - Modern Attendance Marking App Logic (Supabase + Dual API Support)
 */

(function () {
  'use strict';

  // Application State
  const state = {
    members: [],
    attendance: {}, // { [memberId]: { status: 'present'|'absent'|'late', timestamp: '09:00:00 AM' } }
    currentDate: getTodayDateString(),
    currentFilter: 'all',
    searchQuery: '',
    dataMode: 'local', // 'supabase' | 'api' | 'local'
  };

  // Pre-populated Default Members for LocalStorage Fallback
  const DEFAULT_MEMBERS = [
    { id: 'MEM-101', name: 'Alex Morgan', role: 'Frontend Developer', department: 'Engineering', avatar: 'AM' },
    { id: 'MEM-102', name: 'Sophia Chen', role: 'UI/UX Designer', department: 'Design', avatar: 'SC' },
    { id: 'MEM-103', name: 'Marcus Johnson', role: 'Backend Developer', department: 'Engineering', avatar: 'MJ' },
    { id: 'MEM-104', name: 'Elena Rostova', role: 'Product Manager', department: 'Product', avatar: 'ER' },
    { id: 'MEM-105', name: 'David Kim', role: 'QA Engineer', department: 'Engineering', avatar: 'DK' },
    { id: 'MEM-106', name: 'Amara Patel', role: 'Data Analyst', department: 'Analytics', avatar: 'AP' },
    { id: 'MEM-107', name: 'Lucas Vance', role: 'DevOps Engineer', department: 'Infrastructure', avatar: 'LV' },
    { id: 'MEM-108', name: 'Zoe Hernandez', role: 'Technical Writer', department: 'Documentation', avatar: 'ZH' }
  ];

  // DOM Elements
  const elements = {
    dateInput: document.getElementById('attendance-date'),
    btnToday: document.getElementById('btn-today'),
    searchInput: document.getElementById('search-input'),
    membersTableBody: document.getElementById('members-table-body'),
    emptyState: document.getElementById('empty-state'),
    
    // Summary Cards & Progress Bars
    statTotal: document.getElementById('stat-total'),
    statPresent: document.getElementById('stat-present'),
    statPresentPct: document.getElementById('stat-present-pct'),
    barPresent: document.getElementById('bar-present'),
    statAbsent: document.getElementById('stat-absent'),
    statAbsentPct: document.getElementById('stat-absent-pct'),
    barAbsent: document.getElementById('bar-absent'),
    statLate: document.getElementById('stat-late'),
    statTurnoutPct: document.getElementById('stat-turnout-pct'),
    barLate: document.getElementById('bar-late'),

    // Filter Pill Counts
    filterPills: document.querySelectorAll('.filter-pill'),
    filterCountAll: document.getElementById('filter-count-all'),
    filterCountPresent: document.getElementById('filter-count-present'),
    filterCountAbsent: document.getElementById('filter-count-absent'),
    filterCountLate: document.getElementById('filter-count-late'),
    filterCountUnmarked: document.getElementById('filter-count-unmarked'),

    // Buttons
    btnMarkAllPresent: document.getElementById('btn-mark-all-present'),
    btnMarkAllAbsent: document.getElementById('btn-mark-all-absent'),
    btnResetDay: document.getElementById('btn-reset-day'),
    btnExportCsv: document.getElementById('btn-export-csv'),
    btnThemeToggle: document.getElementById('btn-theme-toggle'),
    btnOpenAddModal: document.getElementById('btn-open-add-modal'),
    
    // Modal
    addMemberModal: document.getElementById('add-member-modal'),
    btnCloseModal: document.getElementById('btn-close-modal'),
    btnCancelModal: document.getElementById('btn-cancel-modal'),
    addMemberForm: document.getElementById('add-member-form'),
    inputName: document.getElementById('input-member-name'),
    inputRole: document.getElementById('input-member-role'),
    inputDept: document.getElementById('input-member-dept'),

    // Status Indicator
    connectionStatus: document.getElementById('connection-status'),
    connectionText: document.getElementById('connection-text'),
    toastContainer: document.getElementById('toast-container')
  };

  // --- INITIALIZATION ---
  async function init() {
    initTheme();
    setupEventListeners();
    
    elements.dateInput.value = state.currentDate;

    // Load data from Supabase, Express API, or LocalStorage
    await loadMembers();
    await loadAttendanceForDate(state.currentDate);
  }

  function getTodayDateString() {
    return new Date().toISOString().split('T')[0];
  }

  // --- THEME CONTROL ---
  function initTheme() {
    const savedTheme = localStorage.getItem('qc_theme');
    if (savedTheme === 'light') {
      document.documentElement.classList.remove('dark');
    } else {
      document.documentElement.classList.add('dark');
    }
  }

  function toggleTheme() {
    const isDark = document.documentElement.classList.toggle('dark');
    localStorage.setItem('qc_theme', isDark ? 'dark' : 'light');
    showToast(`Switched to ${isDark ? 'Dark' : 'Light'} Mode`, 'info');
  }

  // --- DATA LOADING & PERSISTENCE ---
  async function loadMembers() {
    // 1. Try Supabase JS SDK direct connection
    if (window.supabaseClient) {
      try {
        const { data, error } = await window.supabaseClient
          .from('members')
          .select('*')
          .order('created_at', { ascending: true });

        if (!error && data) {
          state.members = data;
          state.dataMode = 'supabase';
          updateConnectionStatus('Supabase Connected');
          return;
        }
      } catch (err) {
        console.warn('Supabase SDK error, trying API fallback', err);
      }
    }

    // 2. Try Express API Endpoint
    try {
      const response = await fetch('/api/members');
      if (response.ok) {
        state.members = await response.json();
        state.dataMode = 'api';
        updateConnectionStatus('Express API Connected');
        return;
      }
    } catch (err) {
      console.log('Backend API unreachable, using LocalStorage fallback mode');
    }

    // 3. LocalStorage Fallback Mode
    state.dataMode = 'local';
    updateConnectionStatus('Local Storage Mode');

    const localMembers = localStorage.getItem('qc_members');
    if (localMembers) {
      state.members = JSON.parse(localMembers);
    } else {
      state.members = DEFAULT_MEMBERS;
      localStorage.setItem('qc_members', JSON.stringify(DEFAULT_MEMBERS));
    }
  }

  async function loadAttendanceForDate(date) {
    if (state.dataMode === 'supabase' && window.supabaseClient) {
      try {
        const { data, error } = await window.supabaseClient
          .from('attendance_logs')
          .select('*')
          .eq('date', date);

        if (!error) {
          const records = {};
          (data || []).forEach(row => {
            records[row.member_id] = { status: row.status, timestamp: row.timestamp };
          });
          state.attendance = records;
          renderApp();
          return;
        }
      } catch (err) {
        console.warn('Supabase fetch attendance error', err);
      }
    }

    if (state.dataMode === 'api') {
      try {
        const response = await fetch(`/api/attendance?date=${date}`);
        if (response.ok) {
          const data = await response.json();
          state.attendance = data.records || {};
          renderApp();
          return;
        }
      } catch (err) {
        console.warn('API error fetching attendance', err);
      }
    }

    // LocalStorage fallback for attendance log
    const key = `qc_attendance_${date}`;
    const localData = localStorage.getItem(key);
    state.attendance = localData ? JSON.parse(localData) : {};
    renderApp();
  }

  function updateConnectionStatus(text) {
    if (!elements.connectionStatus) return;
    elements.connectionText.textContent = text;
    
    if (text.includes('Supabase')) {
      elements.connectionStatus.className = 'hidden sm:flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20';
    } else if (text.includes('API')) {
      elements.connectionStatus.className = 'hidden sm:flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/20';
    } else {
      elements.connectionStatus.className = 'hidden sm:flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20';
    }
  }

  // --- ATTENDANCE ACTIONS ---
  async function setMemberStatus(memberId, status) {
    const member = state.members.find(m => m.id === memberId);
    if (!member) return;

    const currentRecord = state.attendance[memberId];
    let newStatus = status;

    if (currentRecord && currentRecord.status === status) {
      newStatus = 'unmarked';
    }

    const timestamp = new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });

    // Optimistic UI Update
    if (newStatus === 'unmarked') {
      delete state.attendance[memberId];
    } else {
      state.attendance[memberId] = { status: newStatus, timestamp };
    }

    renderApp();

    const statusLabels = { present: 'Present', absent: 'Absent', late: 'Late', unmarked: 'Unmarked' };
    const statusTypes = { present: 'success', absent: 'danger', late: 'warning', unmarked: 'info' };
    
    showToast(`${member.name} marked as ${statusLabels[newStatus]}`, statusTypes[newStatus]);

    // Persist changes
    if (state.dataMode === 'supabase' && window.supabaseClient) {
      if (newStatus === 'unmarked') {
        await window.supabaseClient.from('attendance_logs').delete().eq('member_id', memberId).eq('date', state.currentDate);
      } else {
        await window.supabaseClient.from('attendance_logs').upsert({
          member_id: memberId,
          date: state.currentDate,
          status: newStatus,
          timestamp
        }, { onConflict: 'member_id, date' });
      }
    } else if (state.dataMode === 'api') {
      await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberId, date: state.currentDate, status: newStatus })
      });
    } else {
      const key = `qc_attendance_${state.currentDate}`;
      localStorage.setItem(key, JSON.stringify(state.attendance));
    }
  }

  async function bulkMarkAttendance(status) {
    const visibleMembers = getFilteredMembers();
    if (visibleMembers.length === 0) {
      showToast('No members available to mark', 'info');
      return;
    }

    const timestamp = new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });

    const targetIds = visibleMembers.map(m => m.id);

    targetIds.forEach(id => {
      state.attendance[id] = { status, timestamp };
    });

    renderApp();
    showToast(`Marked ${targetIds.length} members as ${status.toUpperCase()}`, status === 'present' ? 'success' : 'danger');

    if (state.dataMode === 'supabase' && window.supabaseClient) {
      const rows = targetIds.map(id => ({ member_id: id, date: state.currentDate, status, timestamp }));
      await window.supabaseClient.from('attendance_logs').upsert(rows, { onConflict: 'member_id, date' });
    } else if (state.dataMode === 'api') {
      await fetch('/api/attendance/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: state.currentDate, status, memberIds: targetIds })
      });
    } else {
      const key = `qc_attendance_${state.currentDate}`;
      localStorage.setItem(key, JSON.stringify(state.attendance));
    }
  }

  async function resetDayLog() {
    if (Object.keys(state.attendance).length === 0) {
      showToast('Attendance log for this day is already empty', 'info');
      return;
    }

    if (!confirm(`Are you sure you want to reset all attendance records for ${state.currentDate}?`)) {
      return;
    }

    state.attendance = {};
    renderApp();
    showToast('Cleared attendance log for today', 'info');

    if (state.dataMode === 'supabase' && window.supabaseClient) {
      await window.supabaseClient.from('attendance_logs').delete().eq('date', state.currentDate);
    } else if (state.dataMode === 'api') {
      await fetch('/api/attendance/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: state.currentDate, status: 'unmarked', memberIds: state.members.map(m => m.id) })
      });
    } else {
      const key = `qc_attendance_${state.currentDate}`;
      localStorage.removeItem(key);
    }
  }

  // --- MEMBER MANAGEMENT ---
  async function addMember(name, role, department) {
    const parts = name.trim().split(' ');
    const avatar = parts.length > 1 
      ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
      : parts[0].substring(0, 2).toUpperCase();

    const id = `MEM-${100 + state.members.length + 1}`;
    const newMember = { id, name: name.trim(), role: role.trim() || 'Team Member', department: department.trim() || 'General', avatar };

    if (state.dataMode === 'supabase' && window.supabaseClient) {
      const { data, error } = await window.supabaseClient.from('members').insert([newMember]).select().single();
      if (!error && data) {
        state.members.push(data);
        renderApp();
        showToast(`Added new member: ${data.name}`, 'success');
        return;
      }
    } else if (state.dataMode === 'api') {
      const response = await fetch('/api/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, role, department })
      });
      if (response.ok) {
        const added = await response.json();
        state.members.push(added);
        renderApp();
        showToast(`Added new member: ${added.name}`, 'success');
        return;
      }
    }

    // Local Storage
    state.members.push(newMember);
    localStorage.setItem('qc_members', JSON.stringify(state.members));
    renderApp();
    showToast(`Added new member: ${newMember.name}`, 'success');
  }

  async function deleteMember(memberId) {
    const member = state.members.find(m => m.id === memberId);
    if (!member) return;

    if (!confirm(`Are you sure you want to remove ${member.name} from the list?`)) {
      return;
    }

    state.members = state.members.filter(m => m.id !== memberId);
    delete state.attendance[memberId];

    renderApp();
    showToast(`Removed ${member.name}`, 'info');

    if (state.dataMode === 'supabase' && window.supabaseClient) {
      await window.supabaseClient.from('members').delete().eq('id', memberId);
    } else if (state.dataMode === 'api') {
      await fetch(`/api/members/${memberId}`, { method: 'DELETE' });
    } else {
      localStorage.setItem('qc_members', JSON.stringify(state.members));
      const key = `qc_attendance_${state.currentDate}`;
      localStorage.setItem(key, JSON.stringify(state.attendance));
    }
  }

  // --- CSV EXPORTER ---
  function exportCSV() {
    if (state.members.length === 0) {
      showToast('No member data available to export', 'danger');
      return;
    }

    let csv = 'Member ID,Full Name,Role,Department,Status,Time Marked\n';

    state.members.forEach(member => {
      const record = state.attendance[member.id];
      const status = record ? record.status.toUpperCase() : 'UNMARKED';
      const time = record ? record.timestamp : 'N/A';
      csv += `"${member.id}","${member.name}","${member.role}","${member.department}","${status}","${time}"\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `QuickCheck_Attendance_${state.currentDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast(`Exported CSV for ${state.currentDate}`, 'success');
  }

  // --- FILTER & RENDER ENGINE ---
  function getFilteredMembers() {
    return state.members.filter(member => {
      const record = state.attendance[member.id];
      const status = record ? record.status : 'unmarked';

      if (state.currentFilter !== 'all' && status !== state.currentFilter) {
        return false;
      }

      if (state.searchQuery) {
        const query = state.searchQuery.toLowerCase();
        return member.name.toLowerCase().includes(query) ||
               member.id.toLowerCase().includes(query) ||
               member.role.toLowerCase().includes(query) ||
               member.department.toLowerCase().includes(query);
      }

      return true;
    });
  }

  function renderApp() {
    renderMetrics();
    renderTable();
  }

  function renderMetrics() {
    const total = state.members.length;
    let presentCount = 0, absentCount = 0, lateCount = 0;

    state.members.forEach(member => {
      const record = state.attendance[member.id];
      if (record) {
        if (record.status === 'present') presentCount++;
        else if (record.status === 'absent') absentCount++;
        else if (record.status === 'late') lateCount++;
      }
    });

    const unmarkedCount = total - (presentCount + absentCount + lateCount);
    const presentPct = total > 0 ? Math.round((presentCount / total) * 100) : 0;
    const absentPct = total > 0 ? Math.round((absentCount / total) * 100) : 0;
    const turnoutPct = total > 0 ? Math.round(((presentCount + lateCount) / total) * 100) : 0;

    elements.statTotal.textContent = total;
    elements.statPresent.textContent = presentCount;
    elements.statPresentPct.textContent = `${presentPct}%`;
    elements.barPresent.style.width = `${presentPct}%`;

    elements.statAbsent.textContent = absentCount;
    elements.statAbsentPct.textContent = `${absentPct}%`;
    elements.barAbsent.style.width = `${absentPct}%`;

    elements.statLate.textContent = lateCount;
    elements.statTurnoutPct.textContent = `${turnoutPct}%`;
    elements.barLate.style.width = `${turnoutPct}%`;

    elements.filterCountAll.textContent = total;
    elements.filterCountPresent.textContent = presentCount;
    elements.filterCountAbsent.textContent = absentCount;
    elements.filterCountLate.textContent = lateCount;
    elements.filterCountUnmarked.textContent = unmarkedCount;
  }

  function renderTable() {
    const filteredMembers = getFilteredMembers();

    if (filteredMembers.length === 0) {
      elements.membersTableBody.innerHTML = '';
      elements.emptyState.classList.remove('hidden');
      return;
    }

    elements.emptyState.classList.add('hidden');

    elements.membersTableBody.innerHTML = filteredMembers.map(member => {
      const record = state.attendance[member.id];
      const status = record ? record.status : 'unmarked';
      const timeMarked = record ? record.timestamp : '—';

      const statusBadges = {
        present: '<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"><i class="fa-solid fa-circle-check text-[10px]"></i> Present</span>',
        absent: '<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20"><i class="fa-solid fa-circle-xmark text-[10px]"></i> Absent</span>',
        late: '<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"><i class="fa-solid fa-clock text-[10px]"></i> Late</span>',
        unmarked: '<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-200/70 dark:bg-slate-800 text-slate-500 dark:text-slate-400"><i class="fa-regular fa-circle text-[10px]"></i> Unmarked</span>'
      };

      const gradients = [
        'from-indigo-500 to-purple-500',
        'from-emerald-400 to-teal-600',
        'from-blue-500 to-cyan-500',
        'from-amber-400 to-orange-500',
        'from-rose-400 to-pink-600'
      ];
      const charCodeSum = member.name.charCodeAt(0) + member.id.charCodeAt(member.id.length - 1);
      const gradient = gradients[charCodeSum % gradients.length];

      return `
        <tr class="hover:bg-slate-50/80 dark:hover:bg-slate-900/40 transition-colors group" data-member-id="${member.id}">
          <td class="py-3.5 px-5">
            <div class="flex items-center gap-3">
              <div class="w-9 h-9 rounded-xl bg-gradient-to-br ${gradient} flex items-center justify-center text-white font-bold text-xs shadow-sm flex-shrink-0">
                ${member.avatar || 'MB'}
              </div>
              <div>
                <h4 class="font-bold text-slate-900 dark:text-slate-100 group-hover:text-emerald-500 transition-colors">${member.name}</h4>
                <p class="text-[11px] font-medium text-slate-500 dark:text-slate-400">${member.id}</p>
              </div>
            </div>
          </td>
          <td class="py-3.5 px-4">
            <div class="font-medium text-slate-800 dark:text-slate-200">${member.role}</div>
            <div class="text-[11px] text-slate-500 dark:text-slate-400">${member.department}</div>
          </td>
          <td class="py-3.5 px-4 text-center">
            ${statusBadges[status]}
          </td>
          <td class="py-3.5 px-5 text-center">
            <div class="inline-flex items-center gap-1.5 bg-slate-200/60 dark:bg-slate-900 p-1 rounded-xl border border-slate-300/40 dark:border-slate-800">
              <button data-action="status" data-status="present" data-id="${member.id}" class="status-btn status-btn-present px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 ${status === 'present' ? 'active' : 'text-slate-600 dark:text-slate-400 hover:bg-emerald-500/10 hover:text-emerald-500'}" title="Mark Present"><i class="fa-solid fa-check text-xs"></i><span>Present</span></button>
              <button data-action="status" data-status="absent" data-id="${member.id}" class="status-btn status-btn-absent px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 ${status === 'absent' ? 'active' : 'text-slate-600 dark:text-slate-400 hover:bg-rose-500/10 hover:text-rose-500'}" title="Mark Absent"><i class="fa-solid fa-xmark text-xs"></i><span>Absent</span></button>
              <button data-action="status" data-status="late" data-id="${member.id}" class="status-btn status-btn-late px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 ${status === 'late' ? 'active' : 'text-slate-600 dark:text-slate-400 hover:bg-amber-500/10 hover:text-amber-500'}" title="Mark Late"><i class="fa-solid fa-clock text-xs"></i><span>Late</span></button>
            </div>
          </td>
          <td class="py-3.5 px-4 text-right font-mono text-[11px] text-slate-500 dark:text-slate-400">
            ${timeMarked}
          </td>
          <td class="py-3.5 px-4 text-center">
            <button data-action="delete" data-id="${member.id}" class="w-7 h-7 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 flex items-center justify-center transition" title="Delete member"><i class="fa-solid fa-trash-can text-xs"></i></button>
          </td>
        </tr>
      `;
    }).join('');
  }

  // --- EVENT LISTENERS ---
  function setupEventListeners() {
    elements.btnThemeToggle.addEventListener('click', toggleTheme);

    elements.dateInput.addEventListener('change', async (e) => {
      state.currentDate = e.target.value;
      await loadAttendanceForDate(state.currentDate);
      showToast(`Viewing attendance for ${state.currentDate}`, 'info');
    });

    elements.btnToday.addEventListener('click', async () => {
      const today = getTodayDateString();
      if (state.currentDate !== today) {
        state.currentDate = today;
        elements.dateInput.value = today;
        await loadAttendanceForDate(today);
        showToast('Switched to Today\'s Log', 'info');
      }
    });

    elements.searchInput.addEventListener('input', (e) => {
      state.searchQuery = e.target.value.trim();
      renderTable();
    });

    elements.filterPills.forEach(pill => {
      pill.addEventListener('click', () => {
        elements.filterPills.forEach(p => {
          p.className = 'filter-pill px-3 py-1.5 text-xs font-semibold rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-900 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 transition';
        });
        pill.className = 'filter-pill px-3 py-1.5 text-xs font-semibold rounded-xl bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-sm transition';
        state.currentFilter = pill.getAttribute('data-filter');
        renderTable();
      });
    });

    elements.membersTableBody.addEventListener('click', (e) => {
      const targetBtn = e.target.closest('button[data-action]');
      if (!targetBtn) return;
      const action = targetBtn.getAttribute('data-action');
      const memberId = targetBtn.getAttribute('data-id');

      if (action === 'status') {
        setMemberStatus(memberId, targetBtn.getAttribute('data-status'));
      } else if (action === 'delete') {
        deleteMember(memberId);
      }
    });

    elements.btnMarkAllPresent.addEventListener('click', () => bulkMarkAttendance('present'));
    elements.btnMarkAllAbsent.addEventListener('click', () => bulkMarkAttendance('absent'));
    elements.btnResetDay.addEventListener('click', resetDayLog);
    elements.btnExportCsv.addEventListener('click', exportCSV);

    elements.btnOpenAddModal.addEventListener('click', openModal);
    elements.btnCloseModal.addEventListener('click', closeModal);
    elements.btnCancelModal.addEventListener('click', closeModal);
    
    elements.addMemberModal.addEventListener('click', (e) => {
      if (e.target === elements.addMemberModal) closeModal();
    });

    elements.addMemberForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = elements.inputName.value.trim();
      const role = elements.inputRole.value.trim();
      const dept = elements.inputDept.value.trim();
      if (name) {
        addMember(name, role, dept);
        closeModal();
        elements.addMemberForm.reset();
      }
    });
  }

  function openModal() {
    elements.addMemberModal.classList.remove('opacity-0', 'pointer-events-none');
    elements.addMemberModal.firstElementChild.classList.remove('scale-95');
    elements.addMemberModal.firstElementChild.classList.add('scale-100');
    elements.inputName.focus();
  }

  function closeModal() {
    elements.addMemberModal.classList.add('opacity-0', 'pointer-events-none');
    elements.addMemberModal.firstElementChild.classList.remove('scale-100');
    elements.addMemberModal.firstElementChild.classList.add('scale-95');
  }

  function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    const bgTypes = {
      success: 'bg-emerald-600 text-white border-emerald-500',
      danger: 'bg-rose-600 text-white border-rose-500',
      warning: 'bg-amber-500 text-white border-amber-400',
      info: 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-slate-700'
    };
    const iconTypes = {
      success: '<i class="fa-solid fa-circle-check"></i>',
      danger: '<i class="fa-solid fa-circle-xmark"></i>',
      warning: '<i class="fa-solid fa-triangle-exclamation"></i>',
      info: '<i class="fa-solid fa-circle-info"></i>'
    };

    toast.className = `toast pointer-events-auto px-4 py-3 rounded-xl shadow-xl text-xs font-semibold flex items-center gap-2.5 border ${bgTypes[type] || bgTypes.info}`;
    toast.innerHTML = `${iconTypes[type] || iconTypes.info} <span>${message}</span>`;
    elements.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('fade-out');
      toast.addEventListener('animationend', () => toast.remove());
    }, 3000);
  }

  document.addEventListener('DOMContentLoaded', init);

})();
