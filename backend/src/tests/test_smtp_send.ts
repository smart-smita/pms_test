import nodemailer from 'nodemailer';

async function testSMTP() {
  console.log('Testing SMTP connection to unitglo.com:465...');

  const transporter = nodemailer.createTransport({
    host: 'unitglo.com',
    port: 465,
    secure: true,
    auth: {
      user: 'api-email@unitglo.com',
      pass: 'PexsL1,wjy){',
    },
    tls: {
      rejectUnauthorized: false,
    },
  });

  try {
    const verified = await transporter.verify();
    console.log('✅ SMTP connection verified successfully:', verified);

    console.log('Sending test mail to smita.tikone@unitglo.com...');
    const info = await transporter.sendMail({
      from: '"PMS ERP" <api-email@unitglo.com>',
      replyTo: 'api-email@unitglo.com',
      to: 'smita.tikone@unitglo.com',
      subject: 'Test Email Verification - PMS ERP',
      text: 'This is a test email confirming SMTP configuration is active and working.',
      html: '<p>This is a test email confirming <strong>SMTP configuration</strong> is active and working from PMS ERP.</p>',
    });

    console.log('✅ Email sent successfully! Message ID:', info.messageId);
  } catch (error) {
    console.error('❌ SMTP test failed:', error);
  }
}

testSMTP();
