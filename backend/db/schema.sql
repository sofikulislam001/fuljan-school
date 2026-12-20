-- ফুলজান আদর্শ বিদ্যালয় — ডেটাবেজ স্কিমা (PostgreSQL / Supabase)
-- একাধিকবার চালালেও সমস্যা নেই (idempotent)

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT
);

CREATE TABLE IF NOT EXISTS academic_years (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name       TEXT NOT NULL UNIQUE,
  is_current BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS classes (
  id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name     TEXT NOT NULL UNIQUE,
  order_no INT  NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS teachers (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name           TEXT NOT NULL,
  designation    TEXT,
  qualification  TEXT,
  phone          TEXT,
  email          TEXT,
  address        TEXT,
  joining_date   DATE,
  photo_url      TEXT,
  active         BOOLEAN NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sections (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  class_id         BIGINT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  name             TEXT NOT NULL,
  class_teacher_id BIGINT REFERENCES teachers(id) ON DELETE SET NULL,
  UNIQUE (class_id, name)
);

CREATE TABLE IF NOT EXISTS students (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_uid       TEXT UNIQUE,
  name              TEXT NOT NULL,
  gender            TEXT,
  dob               DATE,
  birth_reg_no      TEXT,
  class_id          BIGINT REFERENCES classes(id),
  section_id        BIGINT REFERENCES sections(id),
  roll              INT,
  year_id           BIGINT REFERENCES academic_years(id),
  father_name       TEXT,
  mother_name       TEXT,
  guardian_name     TEXT,
  guardian_phone    TEXT,
  present_address   TEXT,
  permanent_address TEXT,
  photo_url         TEXT,
  status            TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_students_class ON students(class_id, section_id, roll);
CREATE UNIQUE INDEX IF NOT EXISTS uq_students_roll
  ON students(year_id, class_id, section_id, roll) WHERE status = 'active' AND roll IS NOT NULL;

CREATE TABLE IF NOT EXISTS users (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  role          TEXT NOT NULL CHECK (role IN ('admin','teacher','student','guardian')),
  username      TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name          TEXT NOT NULL,
  phone         TEXT,
  email         TEXT,
  student_id    BIGINT REFERENCES students(id) ON DELETE CASCADE,
  teacher_id    BIGINT REFERENCES teachers(id) ON DELETE CASCADE,
  permissions   JSONB NOT NULL DEFAULT '[]'::jsonb,
  active        BOOLEAN NOT NULL DEFAULT TRUE,
  failed_logins INT NOT NULL DEFAULT 0,
  locked_until  TIMESTAMPTZ,
  reset_code_hash TEXT,
  reset_expires   TIMESTAMPTZ,
  last_login    TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS admissions (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admission_no    TEXT UNIQUE,
  student_name    TEXT NOT NULL,
  gender          TEXT,
  dob             DATE,
  birth_reg_no    TEXT,
  class_id        BIGINT REFERENCES classes(id),
  father_name     TEXT,
  mother_name     TEXT,
  guardian_name   TEXT,
  guardian_phone  TEXT,
  present_address TEXT,
  permanent_address TEXT,
  photo_url       TEXT,
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  reject_reason   TEXT,
  student_id      BIGINT REFERENCES students(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at      TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS attendance (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  date       DATE   NOT NULL,
  status     TEXT   NOT NULL CHECK (status IN ('present','absent','leave')),
  marked_by  BIGINT REFERENCES users(id),
  UNIQUE (student_id, date)
);
CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance(date);

CREATE TABLE IF NOT EXISTS teacher_attendance (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  teacher_id BIGINT NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  date       DATE   NOT NULL,
  status     TEXT   NOT NULL CHECK (status IN ('present','absent','leave')),
  UNIQUE (teacher_id, date)
);

CREATE TABLE IF NOT EXISTS subjects (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  class_id   BIGINT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  full_marks INT  NOT NULL DEFAULT 100,
  UNIQUE (class_id, name)
);

CREATE TABLE IF NOT EXISTS exams (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name       TEXT NOT NULL,
  year_id    BIGINT REFERENCES academic_years(id),
  class_id   BIGINT NOT NULL REFERENCES classes(id),
  start_date DATE,
  end_date   DATE,
  published  BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS exam_routine (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  exam_id    BIGINT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  subject_id BIGINT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  exam_date  DATE NOT NULL,
  start_time TIME,
  end_time   TIME,
  UNIQUE (exam_id, subject_id)
);

CREATE TABLE IF NOT EXISTS marks (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  exam_id    BIGINT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  subject_id BIGINT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  marks      NUMERIC(6,2) NOT NULL CHECK (marks >= 0),
  UNIQUE (exam_id, student_id, subject_id)
);

CREATE TABLE IF NOT EXISTS grade_scale (
  id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  min_mark  NUMERIC(5,2) NOT NULL,
  max_mark  NUMERIC(5,2) NOT NULL,
  grade     TEXT NOT NULL,
  point     NUMERIC(3,2) NOT NULL
);

CREATE TABLE IF NOT EXISTS notices (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title      TEXT NOT NULL,
  body       TEXT,
  category   TEXT NOT NULL DEFAULT 'general'
             CHECK (category IN ('general','exam','admission','holiday','urgent')),
  image_url  TEXT,
  pdf_url    TEXT,
  created_by BIGINT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS fee_types (
  id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name     TEXT NOT NULL UNIQUE,
  kind     TEXT NOT NULL DEFAULT 'other' CHECK (kind IN ('admission','monthly','exam','other')),
  amount   NUMERIC(10,2) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS payments (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  receipt_no  TEXT UNIQUE,
  student_id  BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  fee_type_id BIGINT NOT NULL REFERENCES fee_types(id),
  period      TEXT,                       -- যেমন 2026-12 (মাসিক বেতনের জন্য)
  amount      NUMERIC(10,2) NOT NULL CHECK (amount > 0),
  paid_on     DATE NOT NULL DEFAULT CURRENT_DATE,
  received_by BIGINT REFERENCES users(id),
  note        TEXT
);
CREATE INDEX IF NOT EXISTS idx_payments_student ON payments(student_id);

CREATE TABLE IF NOT EXISTS transactions (   -- আয়-ব্যয়
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  type       TEXT NOT NULL CHECK (type IN ('income','expense')),
  category   TEXT,
  amount     NUMERIC(10,2) NOT NULL CHECK (amount > 0),
  date       DATE NOT NULL DEFAULT CURRENT_DATE,
  note       TEXT,
  payment_id BIGINT UNIQUE REFERENCES payments(id) ON DELETE CASCADE,
  created_by BIGINT REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);

CREATE TABLE IF NOT EXISTS certificates (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  cert_uid   TEXT NOT NULL UNIQUE,         -- QR যাচাইয়ের ইউনিক আইডি
  type       TEXT NOT NULL CHECK (type IN ('prosongsha','studying','transfer','character','attestation')),
  student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  issued_on  DATE NOT NULL DEFAULT CURRENT_DATE,
  data       JSONB NOT NULL DEFAULT '{}'::jsonb,
  issued_by  BIGINT REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS activity_log (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    BIGINT REFERENCES users(id) ON DELETE SET NULL,
  action     TEXT NOT NULL,
  detail     TEXT,
  ip         TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_log(created_at DESC);

CREATE TABLE IF NOT EXISTS media (            -- হোম পেজের ব্যানার ও অনুষ্ঠানের ছবি (ক্লায়েন্টে ছোট করা JPEG)
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind       TEXT NOT NULL CHECK (kind IN ('banner','gallery')),
  title      TEXT,
  caption    TEXT,
  mime       TEXT NOT NULL,
  data       BYTEA NOT NULL,
  size       INT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_media_kind ON media(kind, active, sort_order, id DESC);

-- নিরাপত্তা: Supabase-এর পাবলিক API (anon key) দিয়ে যেন কেউ টেবিল না পড়তে পারে।
-- আমাদের সার্ভার সরাসরি postgres ইউজারে যুক্ত হয়, তাই RLS তার কাজে বাধা দেয় না।
-- শিক্ষার্থীর লগইন ফোন + ছবি (ছবি ক্লায়েন্টে ছোট করা JPEG; শুধু অনুমোদিত API দিয়ে দেখা যায়)
ALTER TABLE students ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE students ADD COLUMN IF NOT EXISTS photo_data BYTEA;
ALTER TABLE students ADD COLUMN IF NOT EXISTS photo_mime TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS uq_students_class_roll ON students(class_id, roll) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_students_phone ON students(phone);

DO $$
DECLARE t RECORD;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;

-- শিক্ষক: ছবি, বিষয়, ক্রম (পাবলিক "শিক্ষকবৃন্দ" পেজের জন্য)
ALTER TABLE teachers ADD COLUMN IF NOT EXISTS photo_data BYTEA;
ALTER TABLE teachers ADD COLUMN IF NOT EXISTS photo_mime TEXT;
ALTER TABLE teachers ADD COLUMN IF NOT EXISTS subject TEXT;
ALTER TABLE teachers ADD COLUMN IF NOT EXISTS sort_order INT NOT NULL DEFAULT 0;
