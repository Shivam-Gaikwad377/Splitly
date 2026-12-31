import { BrevoClient } from "@getbrevo/brevo";
import { env } from "../../config/env";

const brevo = new BrevoClient({
    apiKey: env.brevo.apiKey,
});

export async function sendVerificationEmail(
    email: string,
    code: string
): Promise<void> {
    await brevo.transactionalEmails.sendTransacEmail({
        sender: {
            name: env.brevo.senderName,
            email: env.brevo.senderEmail,
        },
        to: [{ email }],
        subject: "Verify your Splitly email",
        textContent: [
            `Your Splitly verification code is ${code}.`,
            "",
            "This code expires in 10 minutes.",
            "If you did not request this code, you can ignore this email.",
        ].join("\n"),
        htmlContent: `
            <h2>Verify your Splitly email</h2>
            <p>Your verification code is:</p>
            <h1>${code}</h1>
            <p>This code expires in 10 minutes.</p>
            <p>If you did not request this code, ignore this email.</p>
        `,
    });
}


export async function sendPasswordResetEmail(
    email: string,
    code: string
): Promise<void> {
    await brevo.transactionalEmails.sendTransacEmail({
        sender: {
            name: env.brevo.senderName,
            email: env.brevo.senderEmail,
        },
        to: [{ email }],
        subject: "Reset your Splitly password",
        textContent: [
            `Your Splitly password-reset code is ${code}.`,
            "",
            "This code expires in 10 minutes.",
            "If you did not request a password reset, you can ignore this email.",
        ].join("\n"),
        htmlContent: `
            <h2>Reset your Splitly password</h2>
            <p>Use this code to reset your password:</p>
            <h1>${code}</h1>
            <p>This code expires in 10 minutes.</p>
            <p>If you did not request a password reset, you can ignore this email.</p>
        `,
    });
}

export async function sendEmailChangeVerificationEmail(
    email: string,
    code: string,
): Promise<void> {
    await brevo.transactionalEmails.sendTransacEmail({
        sender: { name: env.brevo.senderName, email: env.brevo.senderEmail },
        to: [{ email }],
        subject: "Confirm your new Splitly email",
        textContent: [
            `Your Splitly email-change verification code is ${code}.`,
            "This code expires in 10 minutes.",
            "If you did not request this change, do not share this code.",
        ].join("\n\n"),
    });
}

export async function sendEmailChangeNotification(
    email: string,
    stage: "requested" | "completed",
): Promise<void> {
    const completed = stage === "completed";
    await brevo.transactionalEmails.sendTransacEmail({
        sender: { name: env.brevo.senderName, email: env.brevo.senderEmail },
        to: [{ email }],
        subject: completed ? "Your Splitly email changed" : "Splitly email change requested",
        textContent: [
            completed
                ? "The email associated with your Splitly account has changed."
                : "An email change was requested for your Splitly account.",
            "If you did not authorize this action, secure your account and contact support.",
        ].join("\n\n"),
    });
}

export async function sendPhoneChangeEmail(email: string, phone: string | null, code?: string) {
    const action = phone === null ? "remove your login number" : "set your login number to " + phone;
    await brevo.transactionalEmails.sendTransacEmail({
        sender: { name: env.brevo.senderName, email: env.brevo.senderEmail },
        to: [{ email }],
        subject: code ? "Approve your Splitly phone change" : "Splitly phone change completed",
        textContent: (code
            ? `To ${action}, enter ${code} within 10 minutes. Never share this code.`
            : `Your request to ${action} was completed.`) +
            " If you did not request this, reset your password immediately.",
    });
}
