// Sends email over SMTP. Gmail works with an app password; see docs/EMAIL_LOGIN.md.
import { createTransport } from "nodemailer";
import { env } from "./env";

export async function sendMail(message: { to: string; subject: string; text: string; html: string }) {
  const { host, port, user, pass, from } = env.smtp;
  const local = ["localhost", "127.0.0.1"].includes(host);
  const transport = createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: port !== 465 && !local, // never send the password in the clear
    auth: { user, pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  await transport.sendMail({ from, ...message });
}
