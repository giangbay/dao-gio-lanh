import mysql from "mysql2/promise";
import { buildSeedMenu, CAFE_LOCATION } from "./services/seedMenu.js";

const requiredEnvironment = ["MYSQL_HOST", "MYSQL_DATABASE", "MYSQL_USER", "MYSQL_PASSWORD"];
const missingEnvironment = requiredEnvironment.filter((key) => !process.env[key]);
if (missingEnvironment.length > 0) {
  throw new Error(
    `Missing MySQL configuration: ${missingEnvironment.join(", ")}. Copy .env.example to .env and set the values.`,
  );
}

// MySQL vừa khởi động lại thì đòi khoá công khai trước khi nhận mật khẩu. Tự lấy khoá qua kết nối chưa mã hoá
// chỉ an toàn khi MySQL nằm ngay trên máy này, nên không bật cho máy khác.
const isLocalServer = ["127.0.0.1", "localhost", "::1"].includes(process.env.MYSQL_HOST);

export const database = mysql.createPool({
  host: process.env.MYSQL_HOST,
  port: Number(process.env.MYSQL_PORT ?? 3306),
  database: process.env.MYSQL_DATABASE,
  user: process.env.MYSQL_USER,
  password: process.env.MYSQL_PASSWORD,
  allowPublicKeyRetrieval: isLocalServer,
  waitForConnections: true,
  connectionLimit: Number(process.env.MYSQL_CONNECTION_LIMIT ?? 10),
  queueLimit: 0,
  charset: "utf8mb4",
  timezone: "Z",
  decimalNumbers: true,
});

// Cột TIMESTAMP được đọc theo múi giờ của phiên, còn mọi phép tính giờ Hà Nội (DATE_ADD 7 giờ, timezone "Z")
// giả định phiên là UTC. Đặt rõ cho mỗi kết nối mới để không phụ thuộc múi giờ MySQL trên máy chủ.
database.pool.on("connection", (connection) => {
  connection.query("SET time_zone = '+00:00'", (error) => {
    if (error) console.error("Không đặt được múi giờ UTC cho kết nối MySQL:", error.message);
  });
});

export async function execute(sql, parameters = []) {
  const [result] = await database.execute(sql, parameters);
  return result;
}

export async function one(sql, parameters = []) {
  const [rows] = await database.execute(sql, parameters);
  return rows[0] ?? null;
}

export async function many(sql, parameters = []) {
  const [rows] = await database.execute(sql, parameters);
  return rows;
}

export async function initializeDatabase() {
  const schema = `
    CREATE TABLE IF NOT EXISTS settings (
      name VARCHAR(60) NOT NULL PRIMARY KEY,
      value JSON NOT NULL,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE IF NOT EXISTS menu_items (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(120) NOT NULL UNIQUE,
      english_name VARCHAR(120) NOT NULL DEFAULT '',
      category VARCHAR(20) NOT NULL DEFAULT 'coffee',
      description VARCHAR(500) NOT NULL,
      introduction TEXT NOT NULL,
      price INT UNSIGNED NOT NULL,
      image VARCHAR(1000) NOT NULL,
      image_alt VARCHAR(250) NOT NULL,
      gallery_images JSON NOT NULL,
      best_seller BOOLEAN NOT NULL DEFAULT FALSE,
      status ENUM('active', 'soldout', 'hidden') NOT NULL DEFAULT 'active',
      sort_order INT NOT NULL DEFAULT 0
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE IF NOT EXISTS users (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(60) NOT NULL,
      email VARCHAR(254) NOT NULL UNIQUE,
      role ENUM('customer', 'staff', 'admin') NOT NULL DEFAULT 'customer',
      password_hash VARCHAR(255) NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE IF NOT EXISTS menu_reviews (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      menu_item_id BIGINT UNSIGNED NOT NULL,
      user_id BIGINT UNSIGNED NOT NULL,
      rating TINYINT UNSIGNED NOT NULL,
      content VARCHAR(600) NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT menu_reviews_item_fk FOREIGN KEY (menu_item_id)
        REFERENCES menu_items(id) ON DELETE CASCADE,
      CONSTRAINT menu_reviews_user_fk FOREIGN KEY (user_id)
        REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE KEY menu_reviews_item_user_unique (menu_item_id, user_id),
      INDEX menu_reviews_item_created_idx (menu_item_id, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash CHAR(64) NOT NULL PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL,
      expires_at BIGINT UNSIGNED NOT NULL,
      CONSTRAINT sessions_user_fk FOREIGN KEY (user_id)
        REFERENCES users(id) ON DELETE CASCADE,
      INDEX sessions_user_id_idx (user_id),
      INDEX sessions_expiry_idx (expires_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE IF NOT EXISTS password_resets (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL,
      token_hash CHAR(64) NOT NULL UNIQUE,
      expires_at BIGINT UNSIGNED NOT NULL,
      used BOOLEAN NOT NULL DEFAULT FALSE,
      created_at BIGINT UNSIGNED NOT NULL,
      CONSTRAINT password_resets_user_fk FOREIGN KEY (user_id)
        REFERENCES users(id) ON DELETE CASCADE,
      INDEX password_resets_user_active_idx (user_id, used, expires_at),
      INDEX password_resets_expiry_idx (expires_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE IF NOT EXISTS staff_shifts (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL,
      shift_date DATE NOT NULL,
      start_time TIME NOT NULL,
      end_time TIME NOT NULL,
      note VARCHAR(300) NOT NULL DEFAULT '',
      is_approved BOOLEAN NOT NULL DEFAULT FALSE,
      is_completed BOOLEAN NOT NULL DEFAULT FALSE,
      overtime_minutes INT UNSIGNED NOT NULL DEFAULT 0,
      completed_at TIMESTAMP NULL,
      check_in_at DATETIME(3) NULL,
      check_out_at DATETIME(3) NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT staff_shifts_user_fk FOREIGN KEY (user_id)
        REFERENCES users(id) ON DELETE CASCADE,
      INDEX staff_shifts_date_idx (shift_date, start_time)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE IF NOT EXISTS staff_shift_history (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      shift_id BIGINT UNSIGNED NOT NULL,
      actor_name VARCHAR(60) NOT NULL,
      staff_name VARCHAR(60) NOT NULL,
      action ENUM('registered', 'cancelled', 'approved') NOT NULL,
      shift_date DATE NOT NULL,
      start_time TIME NOT NULL,
      end_time TIME NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX staff_shift_history_created_idx (created_at, id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE IF NOT EXISTS posts (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL,
      content VARCHAR(2000) NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT posts_user_fk FOREIGN KEY (user_id)
        REFERENCES users(id) ON DELETE CASCADE,
      INDEX posts_created_at_idx (created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE IF NOT EXISTS cms_items (
      kind VARCHAR(16) NOT NULL,
      id VARCHAR(120) NOT NULL,
      data LONGTEXT NOT NULL,
      updated BIGINT NOT NULL,
      PRIMARY KEY (kind, id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE IF NOT EXISTS site_page_views (
      view_date DATE NOT NULL,
      path VARCHAR(300) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
      views INT UNSIGNED NOT NULL DEFAULT 0,
      PRIMARY KEY (view_date, path)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE IF NOT EXISTS orders (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NULL,
      customer_name VARCHAR(120) NOT NULL,
      customer_phone VARCHAR(40) NOT NULL,
      fulfillment ENUM('dine_in', 'takeaway') NOT NULL,
      table_number VARCHAR(20) NULL,
      status ENUM('awaiting_payment', 'pending', 'preparing', 'completed', 'cancelled') NOT NULL,
      total INT UNSIGNED NOT NULL,
      note VARCHAR(300) NOT NULL DEFAULT '',
      client_key CHAR(36) NULL UNIQUE,
      mail_status ENUM('pending', 'sent', 'failed', 'off') NOT NULL DEFAULT 'pending',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT orders_user_fk FOREIGN KEY (user_id)
        REFERENCES users(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE IF NOT EXISTS order_items (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      order_id BIGINT UNSIGNED NOT NULL,
      item_name VARCHAR(120) NOT NULL,
      quantity INT UNSIGNED NOT NULL,
      unit_price INT UNSIGNED NOT NULL,
      CONSTRAINT order_items_order_fk FOREIGN KEY (order_id)
        REFERENCES orders(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE IF NOT EXISTS order_changes (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      order_id BIGINT UNSIGNED NOT NULL,
      actor_name VARCHAR(60) NOT NULL,
      summary VARCHAR(500) NOT NULL,
      old_total INT UNSIGNED NOT NULL,
      new_total INT UNSIGNED NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT order_changes_order_fk FOREIGN KEY (order_id)
        REFERENCES orders(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE IF NOT EXISTS order_payments (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      order_id BIGINT UNSIGNED NOT NULL,
      method VARCHAR(16) NOT NULL,
      amount INT NOT NULL,
      actor_id BIGINT UNSIGNED NULL,
      actor_name VARCHAR(60) NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT order_payments_order_fk FOREIGN KEY (order_id)
        REFERENCES orders(id) ON DELETE CASCADE,
      CONSTRAINT order_payments_actor_fk FOREIGN KEY (actor_id)
        REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL,
      endpoint_hash CHAR(64) NOT NULL UNIQUE,
      subscription JSON NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT push_subscriptions_user_fk FOREIGN KEY (user_id)
        REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE IF NOT EXISTS account_changes (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL,
      actor_id BIGINT UNSIGNED NULL,
      actor_name VARCHAR(60) NOT NULL,
      summary VARCHAR(200) NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT account_changes_user_fk FOREIGN KEY (user_id)
        REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT account_changes_actor_fk FOREIGN KEY (actor_id)
        REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE IF NOT EXISTS site_visitors (
      visitor CHAR(64) NOT NULL PRIMARY KEY,
      first_date DATE NOT NULL,
      last_date DATE NOT NULL,
      user_id BIGINT UNSIGNED NULL,
      is_staff BOOLEAN NOT NULL DEFAULT FALSE,
      CONSTRAINT site_visitors_user_fk FOREIGN KEY (user_id)
        REFERENCES users(id) ON DELETE SET NULL,
      INDEX site_visitors_last_date_idx (last_date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE IF NOT EXISTS site_visitor_days (
      view_date DATE NOT NULL,
      visitor CHAR(64) NOT NULL,
      views INT UNSIGNED NOT NULL DEFAULT 0,
      PRIMARY KEY (view_date, visitor),
      CONSTRAINT site_visitor_days_visitor_fk FOREIGN KEY (visitor)
        REFERENCES site_visitors(visitor) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE IF NOT EXISTS locations (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(120) NOT NULL,
      address VARCHAR(250) NOT NULL,
      city VARCHAR(120) NOT NULL,
      phone VARCHAR(40) NOT NULL,
      opening_hours VARCHAR(120) NOT NULL,
      amenities JSON NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE IF NOT EXISTS comments (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(60) NOT NULL,
      message VARCHAR(600) NOT NULL,
      user_id BIGINT UNSIGNED NULL,
      post_id BIGINT UNSIGNED NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT comments_user_fk FOREIGN KEY (user_id)
        REFERENCES users(id) ON DELETE SET NULL,
      CONSTRAINT comments_post_fk FOREIGN KEY (post_id)
        REFERENCES posts(id) ON DELETE CASCADE,
      INDEX comments_post_idx (post_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `;
  for (const statement of schema.split(";").map((item) => item.trim()).filter(Boolean)) {
    await database.query(statement);
  }

  const [departmentColumn] = await database.query("SHOW COLUMNS FROM users LIKE 'department'");
  if (departmentColumn.length === 0) await database.query("ALTER TABLE users ADD COLUMN department VARCHAR(40) NULL AFTER role");

  const [staffShiftColumns] = await database.query("SHOW COLUMNS FROM staff_shifts");
  const staffShiftColumnNames = new Set(staffShiftColumns.map(({ Field }) => Field));
  if (!staffShiftColumnNames.has("is_approved")) {
    await database.query(
      "ALTER TABLE staff_shifts ADD COLUMN is_approved BOOLEAN NOT NULL DEFAULT FALSE AFTER note",
    );
    await database.query("UPDATE staff_shifts SET is_approved = TRUE");
  }
  if (!staffShiftColumnNames.has("is_completed")) {
    await database.query(
      "ALTER TABLE staff_shifts ADD COLUMN is_completed BOOLEAN NOT NULL DEFAULT FALSE AFTER note",
    );
  }
  if (!staffShiftColumnNames.has("overtime_minutes")) {
    await database.query(
      "ALTER TABLE staff_shifts ADD COLUMN overtime_minutes INT UNSIGNED NOT NULL DEFAULT 0 AFTER is_completed",
    );
  }
  if (!staffShiftColumnNames.has("completed_at")) {
    await database.query(
      "ALTER TABLE staff_shifts ADD COLUMN completed_at TIMESTAMP NULL AFTER overtime_minutes",
    );
  }
  if (!staffShiftColumnNames.has("check_in_at")) {
    await database.query(
      "ALTER TABLE staff_shifts ADD COLUMN check_in_at DATETIME(3) NULL AFTER completed_at",
    );
  }
  if (!staffShiftColumnNames.has("check_out_at")) {
    await database.query(
      "ALTER TABLE staff_shifts ADD COLUMN check_out_at DATETIME(3) NULL AFTER check_in_at",
    );
  }

  // Giờ do nhân viên tự khai, chờ quản trị viên xác nhận. Tách khỏi giờ bấm thật để hai bên còn đối chiếu.
  if (!staffShiftColumnNames.has("claimed_in_at")) {
    await database.query(`
      ALTER TABLE staff_shifts
      ADD COLUMN claimed_in_at DATETIME(3) NULL AFTER check_out_at,
      ADD COLUMN claimed_out_at DATETIME(3) NULL AFTER claimed_in_at,
      ADD COLUMN claim_note VARCHAR(200) NOT NULL DEFAULT '' AFTER claimed_out_at
    `);
  }

  // Ca không có giờ bấm mà quản trị viên xác nhận đã đi làm: tính đủ thời lượng của ca, giờ vào giờ ra vẫn để trống.
  if (!staffShiftColumnNames.has("is_full_shift")) {
    await database.query(
      "ALTER TABLE staff_shifts ADD COLUMN is_full_shift BOOLEAN NOT NULL DEFAULT FALSE AFTER is_completed",
    );
  }

  // Từ 28/12/2026 giờ làm sau giờ kết thúc ca là tăng ca. Ca đã xác nhận trước đó coi như đã chốt lương, nên giữ cách tính cũ.
  if (!staffShiftColumnNames.has("uses_old_overtime")) {
    await database.query(
      "ALTER TABLE staff_shifts ADD COLUMN uses_old_overtime BOOLEAN NOT NULL DEFAULT FALSE AFTER is_full_shift",
    );
    await database.query("UPDATE staff_shifts SET uses_old_overtime = TRUE WHERE is_completed = TRUE");
  }

  const [orderColumns] = await database.query("SHOW COLUMNS FROM orders");
  const orderColumnNames = new Set(orderColumns.map(({ Field }) => Field));
  const orderStatusColumn = orderColumns.find(({ Field }) => Field === "status");
  if (
    !orderStatusColumn.Type.includes("'awaiting_payment'") ||
    !orderStatusColumn.Type.includes("'cancelled'")
  ) {
    await database.query(`
      ALTER TABLE orders
      MODIFY status ENUM('awaiting_payment', 'pending', 'preparing', 'completed', 'cancelled') NOT NULL
    `);
  }
  if (orderColumns.find(({ Field }) => Field === "user_id")?.Null === "NO") {
    await database.query("ALTER TABLE orders MODIFY user_id BIGINT UNSIGNED NULL");
  }
  if (!orderColumnNames.has("customer_name")) {
    await database.query(
      "ALTER TABLE orders ADD COLUMN customer_name VARCHAR(120) NOT NULL DEFAULT '' AFTER user_id",
    );
    await database.query(`
      UPDATE orders
      JOIN users ON users.id = orders.user_id
      SET orders.customer_name = users.name
      WHERE orders.customer_name = ''
    `);
  }
  if (!orderColumnNames.has("customer_phone")) {
    await database.query(
      "ALTER TABLE orders ADD COLUMN customer_phone VARCHAR(40) NOT NULL DEFAULT '' AFTER customer_name",
    );
  }
  if (!orderColumnNames.has("fulfillment")) {
    await database.query(
      "ALTER TABLE orders ADD COLUMN fulfillment ENUM('dine_in', 'takeaway') NOT NULL DEFAULT 'takeaway' AFTER customer_phone",
    );
  }
  if (!orderColumnNames.has("table_number")) {
    await database.query(
      "ALTER TABLE orders ADD COLUMN table_number VARCHAR(20) NULL AFTER fulfillment",
    );
  }
  if (!orderColumnNames.has("note")) {
    await database.query(
      "ALTER TABLE orders ADD COLUMN note VARCHAR(300) NOT NULL DEFAULT '' AFTER total",
    );
  }
  if (!orderColumnNames.has("client_key")) {
    await database.query(
      "ALTER TABLE orders ADD COLUMN client_key CHAR(36) NULL UNIQUE AFTER note",
    );
  }
  if (!orderColumnNames.has("mail_status")) {
    await database.query(
      "ALTER TABLE orders ADD COLUMN mail_status ENUM('pending', 'sent', 'failed', 'off') NOT NULL DEFAULT 'off' AFTER client_key",
    );
  }
  // Đơn tạo tại quầy: nơi tạo đơn (web, counter), cách trả tiền và nhân viên tạo đơn.
  if (!orderColumnNames.has("channel")) {
    await database.query("ALTER TABLE orders ADD COLUMN channel VARCHAR(16) NOT NULL DEFAULT 'web' AFTER id");
  }
  if (!orderColumnNames.has("payment")) {
    await database.query("ALTER TABLE orders ADD COLUMN payment VARCHAR(16) NULL AFTER total");
  }
  if (!orderColumnNames.has("ready_at")) {
    await database.query("ALTER TABLE orders ADD COLUMN ready_at DATETIME NULL AFTER status");
  }
  // Đã đưa món cho khách mà chưa thu tiền, ví dụ khách ngồi tại bàn trả sau.
  if (!orderColumnNames.has("served_at")) {
    await database.query("ALTER TABLE orders ADD COLUMN served_at DATETIME NULL AFTER ready_at");
  }
  // Sổ thu tiền có từ 24/12/2026. Đơn cũ đã ghi cách trả tiền hoặc đã giao xong thì coi như đã thu đủ.
  await database.query(`
    INSERT INTO order_payments (order_id, method, amount, actor_name, created_at)
    SELECT orders.id, COALESCE(orders.payment, 'cash'), orders.total, 'Dữ liệu cũ', orders.created_at
    FROM orders
    WHERE (orders.payment IS NOT NULL OR orders.status = 'completed') AND orders.status <> 'cancelled'
      AND NOT EXISTS (SELECT 1 FROM settings WHERE settings.name = 'order_payments_seed')
      AND NOT EXISTS (SELECT 1 FROM order_payments WHERE order_payments.order_id = orders.id)
  `);
  await database.query("INSERT IGNORE INTO settings (name, value) VALUES ('order_payments_seed', JSON_OBJECT('at', UTC_TIMESTAMP()))");
  if (!orderColumnNames.has("reminded_at")) {
    await database.query("ALTER TABLE orders ADD COLUMN reminded_at DATETIME NULL AFTER ready_at");
  }
  if (!orderColumnNames.has("created_by")) {
    await database.query(`
      ALTER TABLE orders
      ADD COLUMN created_by BIGINT UNSIGNED NULL AFTER user_id,
      ADD CONSTRAINT orders_creator_fk FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    `);
  }
  await database.query(`
    UPDATE orders
    JOIN users ON users.id = orders.user_id
    SET orders.customer_name = users.name
    WHERE orders.customer_name = ''
  `);

  const [orderItemColumns] = await database.query("SHOW COLUMNS FROM order_items LIKE 'menu_item_id'");
  if (orderItemColumns.length === 0) {
    await database.query("ALTER TABLE order_items ADD COLUMN menu_item_id BIGINT UNSIGNED NULL AFTER order_id");
  }
  const [historyColumns] = await database.query("SHOW COLUMNS FROM staff_shift_history LIKE 'staff_id'");
  if (historyColumns.length === 0) {
    await database.query(`
      ALTER TABLE staff_shift_history
      ADD COLUMN actor_id BIGINT UNSIGNED NULL AFTER shift_id,
      ADD COLUMN staff_id BIGINT UNSIGNED NULL AFTER actor_name
    `);
  }

  const [categoryColumn] = await database.query(
    "SHOW COLUMNS FROM menu_items LIKE 'category'",
  );
  if (categoryColumn.length === 0) {
    await database.query(
      "ALTER TABLE menu_items ADD COLUMN category VARCHAR(20) NOT NULL DEFAULT 'coffee' AFTER name",
    );
  }

  const [bestSellerColumn] = await database.query(
    "SHOW COLUMNS FROM menu_items LIKE 'best_seller'",
  );
  if (bestSellerColumn.length === 0) {
    await database.query(
      "ALTER TABLE menu_items ADD COLUMN best_seller BOOLEAN NOT NULL DEFAULT FALSE AFTER image_alt",
    );
  }

  const [introductionColumn] = await database.query(
    "SHOW COLUMNS FROM menu_items LIKE 'introduction'",
  );
  if (introductionColumn.length === 0) {
    await database.query(
      "ALTER TABLE menu_items ADD COLUMN introduction TEXT NOT NULL AFTER description",
    );
    await database.query(
      "UPDATE menu_items SET introduction = description WHERE introduction = ''",
    );
  }

  const [galleryColumn] = await database.query(
    "SHOW COLUMNS FROM menu_items LIKE 'gallery_images'",
  );
  if (galleryColumn.length === 0) {
    await database.query(
      "ALTER TABLE menu_items ADD COLUMN gallery_images JSON NULL AFTER image_alt",
    );
  }
  await database.query(
    "UPDATE menu_items SET gallery_images = JSON_ARRAY() WHERE gallery_images IS NULL",
  );
  if (galleryColumn.length === 0 || galleryColumn[0].Null === "YES") {
    await database.query(
      "ALTER TABLE menu_items MODIFY gallery_images JSON NOT NULL",
    );
  }
  const [menuColumns] = await database.query("SHOW COLUMNS FROM menu_items");
  const menuColumnNames = new Set(menuColumns.map(({ Field }) => Field));
  if (!menuColumnNames.has("english_name")) {
    await database.query(
      "ALTER TABLE menu_items ADD COLUMN english_name VARCHAR(120) NOT NULL DEFAULT '' AFTER name",
    );
  }
  if (!menuColumnNames.has("status")) {
    await database.query(
      "ALTER TABLE menu_items ADD COLUMN status ENUM('active', 'soldout', 'hidden') NOT NULL DEFAULT 'active' AFTER best_seller",
    );
  }

  await seedCafeData();
}

// Chỉ nạp menu và địa chỉ thật một lần. Sau đó trang quản trị là nơi sửa giá,
// tên và ẩn món, nên khởi động lại không được ghi đè.
async function seedCafeData() {
  const connection = await database.getConnection();
  try {
    await connection.beginTransaction();
    const [marker] = await connection.execute(
      "INSERT IGNORE INTO settings (name, value) VALUES ('menu_seed', JSON_OBJECT('at', ?))",
      [new Date().toISOString()],
    );
    if (marker.affectedRows === 1) {
      for (const [index, item] of buildSeedMenu().entries()) {
        await connection.execute(
          `INSERT IGNORE INTO menu_items
            (name, english_name, category, description, introduction, price,
              image, image_alt, gallery_images, best_seller, sort_order)
           VALUES (?, ?, ?, '', '', ?, ?, ?, JSON_ARRAY(), FALSE, ?)`,
          [
            item.name,
            item.englishName,
            item.category,
            item.price,
            item.image,
            item.imageAlt,
            index + 1,
          ],
        );
      }
      await connection.execute(
        `INSERT INTO locations (name, address, city, phone, opening_hours, amenities)
         SELECT ?, ?, ?, ?, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM locations)`,
        [
          CAFE_LOCATION.name,
          CAFE_LOCATION.address,
          CAFE_LOCATION.city,
          CAFE_LOCATION.phone,
          CAFE_LOCATION.openingHours,
          JSON.stringify(CAFE_LOCATION.amenities),
        ],
      );
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function closeDatabase() {
  await database.end();
}
