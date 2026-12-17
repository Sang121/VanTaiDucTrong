import crypto from 'node:crypto';
import readline from 'node:readline';

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => rl.question(question, (answer) => { rl.close(); resolve(answer.trim()); }));
}

function askHidden(question) {
  const input = process.stdin;
  if (!input.isTTY || typeof input.setRawMode !== 'function') {
    return ask(`${question} (nhập sẽ hiển thị trên terminal không tương tác): `);
  }
  return new Promise((resolve) => {
    let value = '';
    process.stdout.write(question);
    input.setRawMode(true);
    input.resume();
    const onData = (buffer) => {
      for (const char of buffer.toString('utf8')) {
        if (char === '\u0003') {
          input.setRawMode(false);
          input.pause();
          input.off('data', onData);
          process.stdout.write('\nĐã hủy.\n');
          process.exit(130);
        }
        if (char === '\r' || char === '\n') {
          input.setRawMode(false);
          input.pause();
          input.off('data', onData);
          process.stdout.write('\n');
          resolve(value);
          return;
        }
        if (char === '\u0008' || char === '\u007f') value = value.slice(0, -1);
        else value += char;
      }
    };
    input.on('data', onData);
  });
}

const username = await ask('Tên đăng nhập owner trong D1: ');
if (!username || username.length > 120) {
  console.error('Tên đăng nhập không hợp lệ.');
  process.exit(1);
}
const password = await askHidden('Mật khẩu mới (tối thiểu 16 ký tự): ');
if (password.length < 16 || password.length > 256) {
  console.error('Mật khẩu phải từ 16 đến 256 ký tự. Không có thay đổi nào được thực hiện.');
  process.exit(1);
}

const iterations = 100_000;
const salt = crypto.randomBytes(16).toString('hex');
const hash = crypto.pbkdf2Sync(password, salt, iterations, 32, 'sha256').toString('hex');
const storedHash = `pbkdf2:${iterations}:${salt}:${hash}`;
const escapedUsername = username.replaceAll("'", "''");
const sql = `UPDATE users SET password_hash = '${storedHash}' WHERE username = '${escapedUsername}' AND role = 'owner';`;
console.log('\nChỉ chạy câu SQL dưới đây trong D1 database đúng sau khi kiểm tra username.');
console.log('Không lưu câu SQL vào mã nguồn hoặc gửi cho người khác.');
console.log(sql);
