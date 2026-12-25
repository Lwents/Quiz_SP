//! SMTP delivery.

use lettre::message::{Mailbox, MultiPart};
use lettre::transport::smtp::authentication::Credentials;
use lettre::{Address, AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor};
use std::time::Duration;

#[derive(Debug, Clone)]
pub struct MailServer {
    pub host: String,
    pub port: u16,
    pub starttls: bool,
    pub username: String,
    pub password: String,
    pub from_email: String,
    pub from_name: String,
}

pub struct Mail {
    pub subject: String,
    pub text: String,
    pub html: String,
}

impl MailServer {
    /// Whether enough is configured to try sending.
    pub fn is_ready(&self) -> bool {
        !self.host.is_empty() && !self.from_email.is_empty() && (self.username.is_empty() || !self.password.is_empty())
    }

    pub async fn send(&self, recipient: &str, mail: Mail) -> anyhow::Result<()> {
        let from = Mailbox::new(Some(self.from_name.clone()), self.from_email.parse::<Address>()?);
        let message = Message::builder()
            .from(from)
            .to(Mailbox::new(None, recipient.parse::<Address>()?))
            .subject(mail.subject)
            .multipart(MultiPart::alternative_plain_html(mail.text, mail.html))?;
        let mut transport = if self.starttls {
            AsyncSmtpTransport::<Tokio1Executor>::starttls_relay(&self.host)?
        } else {
            AsyncSmtpTransport::<Tokio1Executor>::relay(&self.host)?
        }
        .port(self.port)
        .timeout(Some(Duration::from_secs(15)));
        if !self.username.is_empty() {
            transport = transport.credentials(Credentials::new(self.username.clone(), self.password.clone()));
        }
        transport.build().send(message).await?;
        Ok(())
    }
}
