import nodemailer from 'nodemailer'
import fs from 'fs'

interface EmailOptions {
    to: string
    cc?: string | string[]
    subject: string
    html: string
    attachments?: Array<{
        filename: string
        content: string | Buffer
        contentType?: string
        encoding?: string
    }>
}

export async function sendEmail(options: EmailOptions) {
    console.log('📧 Iniciando envío de email...')
    console.log('📧 Usuario:', process.env.GMAIL_USER)
    const cc = options.cc || [
        'app.pampaustral@gmail.com',
        'contactopampaustral@gmail.com'
    ]
    console.log('📧 Destinatarios:', options.to)
    console.log('📧 CC:', cc)
    console.log('📎 Adjuntos:', options.attachments?.length || 0)

    // Configurar transporte con TLS config
    const transporter = nodemailer.createTransport({
        host: 'smtp.gmail.com',
        port: 587,
        secure: false,
        auth: {
            user: process.env.GMAIL_USER,
            pass: process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, '')
        },
        tls: {
            // No rechazar certificados no autorizados (solo para desarrollo)
            rejectUnauthorized: false
        }
    })

    // Verificar conexión
    try {
        await transporter.verify()
        console.log('✅ Conexión SMTP verificada')
    } catch (error) {
        console.error('❌ Error verificando conexión SMTP:', error)
        throw error
    }

    // Preparar mensaje
    const attachments = [...(options.attachments || [])]
    const logoPath = `${process.cwd()}/public/images/logos/PAMPA_MG_2025_017.png`
    if (fs.existsSync(logoPath)) {
        attachments.push({
            filename: 'PAMPA_MG_2025_017.png',
            content: fs.readFileSync(logoPath),
            contentType: 'image/png',
            cid: 'logo-pampa'
        } as any)
    }
    const mailOptions = {
        from: `"${process.env.EMAIL_FROM_NAME || 'Pampa Austral'}" <${process.env.EMAIL_FROM_ADDRESS || 'codificacion@pampaustral.cl'}>`,
        to: options.to,
        cc,
        subject: options.subject,
        html: options.html,
        attachments
    }

    console.log('📤 Enviando email...')

    // Enviar email
    const info = await transporter.sendMail(mailOptions)

    console.log('✅ Email enviado. Message ID:', info.messageId)

    if (options.attachments && options.attachments.length > 0) {
        console.log('📎 Adjuntos enviados:', options.attachments.map(a => a.filename).join(', '))
    }

    return info
}
