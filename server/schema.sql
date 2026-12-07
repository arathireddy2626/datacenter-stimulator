CREATE TABLE IF NOT EXISTS users (
  id CHAR(36) PRIMARY KEY,
  username VARCHAR(32) NOT NULL UNIQUE,
  email VARCHAR(254) NOT NULL UNIQUE,
  password_hash VARCHAR(128) NOT NULL,
  name VARCHAR(160) NOT NULL,
  phone VARCHAR(32),
  role ENUM('admin', 'instructor', 'student', 'viewer') NOT NULL,
  training_role VARCHAR(32),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sessions (
  token_hash BINARY(32) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_sessions_expiry (expires_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS account_requests (
  id CHAR(36) PRIMARY KEY,
  first_name VARCHAR(80) NOT NULL,
  last_name VARCHAR(80) NOT NULL,
  username VARCHAR(32) NOT NULL UNIQUE,
  email VARCHAR(254) NOT NULL UNIQUE,
  phone VARCHAR(32) NOT NULL,
  requested_role ENUM('student', 'instructor', 'viewer') NOT NULL,
  status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  reason VARCHAR(1000),
  decided_by CHAR(36),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  decided_at DATETIME(3),
  CONSTRAINT fk_requests_decider FOREIGN KEY (decided_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_requests_status_created (status, created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `groups` (
  id CHAR(36) PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  created_by CHAR(36),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_groups_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS group_memberships (
  group_id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  member_role ENUM('instructor', 'student') NOT NULL,
  added_by CHAR(36),
  added_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (group_id, user_id),
  CONSTRAINT fk_memberships_group FOREIGN KEY (group_id) REFERENCES `groups`(id) ON DELETE CASCADE,
  CONSTRAINT fk_memberships_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_memberships_adder FOREIGN KEY (added_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_memberships_user_role (user_id, member_role)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS equipment (
  id VARCHAR(80) PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  kind VARCHAR(60) NOT NULL,
  details JSON,
  is_custom BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS failures (
  id VARCHAR(80) PRIMARY KEY,
  equipment_kind VARCHAR(60) NOT NULL,
  title VARCHAR(200) NOT NULL,
  severity ENUM('normal', 'warning', 'critical') NOT NULL,
  expected_action TEXT NOT NULL,
  is_predefined BOOLEAN NOT NULL DEFAULT FALSE,
  created_by CHAR(36),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_failures_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_failures_kind (equipment_kind)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS master_topology (
  id TINYINT UNSIGNED PRIMARY KEY,
  revision INT UNSIGNED NOT NULL,
  diagram JSON NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT chk_master_topology_singleton CHECK (id = 1)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS questions (
  id CHAR(36) PRIMARY KEY,
  question_number BIGINT UNSIGNED NOT NULL AUTO_INCREMENT UNIQUE,
  instructor_id CHAR(36) NOT NULL,
  prompt TEXT NOT NULL,
  question_type ENUM('group', 'individual') NOT NULL,
  group_id CHAR(36),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_questions_instructor FOREIGN KEY (instructor_id) REFERENCES users(id),
  CONSTRAINT fk_questions_group FOREIGN KEY (group_id) REFERENCES `groups`(id) ON DELETE SET NULL,
  INDEX idx_questions_instructor_created (instructor_id, created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS scenarios (
  id CHAR(36) PRIMARY KEY,
  question_id CHAR(36) NOT NULL UNIQUE,
  equipment_id VARCHAR(80) NOT NULL,
  failure_id VARCHAR(80) NOT NULL,
  instructor_id CHAR(36) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  occurred_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_scenarios_question FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE,
  CONSTRAINT fk_scenarios_equipment FOREIGN KEY (equipment_id) REFERENCES equipment(id),
  CONSTRAINT fk_scenarios_failure FOREIGN KEY (failure_id) REFERENCES failures(id),
  CONSTRAINT fk_scenarios_instructor FOREIGN KEY (instructor_id) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS question_diagrams (
  question_id CHAR(36) PRIMARY KEY,
  master_revision INT UNSIGNED NOT NULL,
  nodes JSON NOT NULL,
  links JSON NOT NULL,
  saved_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_question_diagrams_question FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS question_assignments (
  question_id CHAR(36) NOT NULL,
  student_id CHAR(36) NOT NULL,
  assigned_by CHAR(36) NOT NULL,
  assigned_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (question_id, student_id),
  CONSTRAINT fk_assignments_question FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE,
  CONSTRAINT fk_assignments_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_assignments_assigner FOREIGN KEY (assigned_by) REFERENCES users(id),
  INDEX idx_assignments_student (student_id, assigned_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS student_responses (
  id CHAR(36) PRIMARY KEY,
  question_id CHAR(36) NOT NULL,
  student_id CHAR(36) NOT NULL,
  answer TEXT NOT NULL,
  submitted_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  score DECIMAL(4,2),
  feedback TEXT,
  graded_by CHAR(36),
  graded_at DATETIME(3),
  feedback_at DATETIME(3),
  UNIQUE KEY uq_response_question_student (question_id, student_id),
  CONSTRAINT fk_responses_question FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE,
  CONSTRAINT fk_responses_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_responses_grader FOREIGN KEY (graded_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT chk_response_score CHECK (score IS NULL OR (score >= 0 AND score <= 10)),
  INDEX idx_responses_submitted (submitted_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS activities (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id CHAR(36),
  event_type VARCHAR(60) NOT NULL,
  detail VARCHAR(1000) NOT NULL,
  question_id CHAR(36),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_activities_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_activities_question FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE SET NULL,
  INDEX idx_activities_created (created_at),
  INDEX idx_activities_user_created (user_id, created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS local_data_imports (
  id VARCHAR(80) PRIMARY KEY,
  imported_by CHAR(36) NOT NULL,
  imported_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  record_counts JSON NOT NULL,
  CONSTRAINT fk_local_imports_user FOREIGN KEY (imported_by) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS simulator_tickets (
  id VARCHAR(80) PRIMARY KEY,
  instructor_id CHAR(36) NOT NULL,
  group_id CHAR(36) NOT NULL,
  equipment_id VARCHAR(80) NOT NULL,
  failure_id VARCHAR(80) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  CONSTRAINT fk_sim_tickets_instructor FOREIGN KEY (instructor_id) REFERENCES users(id),
  CONSTRAINT fk_sim_tickets_group FOREIGN KEY (group_id) REFERENCES `groups`(id),
  CONSTRAINT fk_sim_tickets_equipment FOREIGN KEY (equipment_id) REFERENCES equipment(id),
  CONSTRAINT fk_sim_tickets_failure FOREIGN KEY (failure_id) REFERENCES failures(id),
  INDEX idx_sim_tickets_group_created (group_id, created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS simulator_responses (
  ticket_id VARCHAR(80) NOT NULL,
  student_id CHAR(36) NOT NULL,
  action VARCHAR(160) NOT NULL,
  answer TEXT NOT NULL,
  submitted_at DATETIME(3) NOT NULL,
  score DECIMAL(4,2),
  feedback TEXT,
  graded_by CHAR(36),
  CONSTRAINT pk_simulator_responses PRIMARY KEY (ticket_id, student_id),
  CONSTRAINT fk_sim_responses_ticket FOREIGN KEY (ticket_id) REFERENCES simulator_tickets(id) ON DELETE CASCADE,
  CONSTRAINT fk_sim_responses_student FOREIGN KEY (student_id) REFERENCES users(id),
  CONSTRAINT fk_sim_responses_grader FOREIGN KEY (graded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS simulator_actions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  ticket_id VARCHAR(80) NOT NULL,
  student_id CHAR(36) NOT NULL,
  action_order SMALLINT UNSIGNED NOT NULL,
  action_type VARCHAR(80) NOT NULL,
  note VARCHAR(1000),
  occurred_at DATETIME(3) NOT NULL,
  CONSTRAINT fk_sim_actions_ticket FOREIGN KEY (ticket_id) REFERENCES simulator_tickets(id) ON DELETE CASCADE,
  CONSTRAINT fk_sim_actions_student FOREIGN KEY (student_id) REFERENCES users(id),
  UNIQUE KEY uq_sim_action_order (ticket_id, student_id, action_order)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS simulator_topologies (
  id VARCHAR(80) PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  published BOOLEAN NOT NULL DEFAULT FALSE,
  nodes JSON NOT NULL,
  links JSON NOT NULL,
  saved_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS simulator_state_records (
  record_type VARCHAR(60) NOT NULL,
  record_key VARCHAR(120) NOT NULL,
  payload JSON NOT NULL,
  saved_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (record_type, record_key)
) ENGINE=InnoDB;
