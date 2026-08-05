-- ========================================================
-- QuickCheck Attendance Application Schema Migration
-- Compatible with Supabase PostgreSQL
-- ========================================================

-- 1. Create members table
CREATE TABLE IF NOT EXISTS public.members (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    role TEXT DEFAULT 'Team Member',
    department TEXT DEFAULT 'General',
    avatar TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Create attendance_logs table
CREATE TABLE IF NOT EXISTS public.attendance_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    member_id TEXT NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    status TEXT NOT NULL CHECK (status IN ('present', 'absent', 'late')),
    timestamp TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT unique_member_date UNIQUE (member_id, date)
);

-- 3. Create Performance Indexes
CREATE INDEX IF NOT EXISTS idx_attendance_date ON public.attendance_logs(date);
CREATE INDEX IF NOT EXISTS idx_attendance_member_id ON public.attendance_logs(member_id);
CREATE INDEX IF NOT EXISTS idx_members_department ON public.members(department);

-- 4. Enable Row Level Security (RLS)
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_logs ENABLE ROW LEVEL SECURITY;

-- 5. Define RLS Policies for Public/Anon Access (Customize for Auth if needed)
CREATE POLICY "Allow public read access on members" 
    ON public.members FOR SELECT 
    USING (true);

CREATE POLICY "Allow public insert/update/delete access on members" 
    ON public.members FOR ALL 
    USING (true) 
    WITH CHECK (true);

CREATE POLICY "Allow public read access on attendance_logs" 
    ON public.attendance_logs FOR SELECT 
    USING (true);

CREATE POLICY "Allow public insert/update/delete access on attendance_logs" 
    ON public.attendance_logs FOR ALL 
    USING (true) 
    WITH CHECK (true);

-- 6. Insert Initial Demo Seed Members
INSERT INTO public.members (id, name, role, department, avatar)
VALUES 
    ('MEM-101', 'Alex Morgan', 'Frontend Developer', 'Engineering', 'AM'),
    ('MEM-102', 'Sophia Chen', 'UI/UX Designer', 'Design', 'SC'),
    ('MEM-103', 'Marcus Johnson', 'Backend Developer', 'Engineering', 'MJ'),
    ('MEM-104', 'Elena Rostova', 'Product Manager', 'Product', 'ER'),
    ('MEM-105', 'David Kim', 'QA Engineer', 'Engineering', 'DK'),
    ('MEM-106', 'Amara Patel', 'Data Analyst', 'Analytics', 'AP'),
    ('MEM-107', 'Lucas Vance', 'DevOps Engineer', 'Infrastructure', 'LV'),
    ('MEM-108', 'Zoe Hernandez', 'Technical Writer', 'Documentation', 'ZH')
ON CONFLICT (id) DO NOTHING;

-- 7. Insert Initial Demo Attendance Logs for Today
INSERT INTO public.attendance_logs (member_id, date, status, timestamp)
VALUES
    ('MEM-101', CURRENT_DATE, 'present', '09:00:15 AM'),
    ('MEM-102', CURRENT_DATE, 'present', '09:05:42 AM'),
    ('MEM-103', CURRENT_DATE, 'late', '09:28:10 AM'),
    ('MEM-104', CURRENT_DATE, 'present', '08:55:00 AM'),
    ('MEM-105', CURRENT_DATE, 'absent', '09:30:00 AM')
ON CONFLICT (member_id, date) DO UPDATE 
SET status = EXCLUDED.status, timestamp = EXCLUDED.timestamp;
