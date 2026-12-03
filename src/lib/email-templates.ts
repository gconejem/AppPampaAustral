interface ServiceCompletionEmailProps {
  clientName: string
  fecha: string
  hora: string
  projectName: string
  projectLocation: string
  tecnicoName: string
  recepcionName: string
  orders: Array<{
    correlativo: string
    descripcion: string
    formato: string
  }>
}

export function getServiceCompletionEmailTemplate(props: ServiceCompletionEmailProps): string {
  const {
    clientName,
    fecha,
    hora,
    projectName,
    projectLocation,
    tecnicoName,
    recepcionName,
    orders
  } = props
  const ordersTableRows = orders.map(order => `
    <tr>
      <td style="padding: 12px; border: 1px solid #e0e0e6; text-align: center; background-color: #f4f4f6;">${order.correlativo}</td>
      <td style="padding: 12px; border: 1px solid #e0e0e6;">${order.descripcion}</td>
      <td style="padding: 12px; border: 1px solid #e0e0e6; text-align: center;">${order.formato}</td>
    </tr>
  `).join('')
  return `<!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <style>
        @media only screen and (max-width: 480px) {
          .content-cell { padding-left: 16px !important; padding-right: 16px !important; }
          .ot-table th, .ot-table td { padding: 8px 6px !important; font-size: 12px !important; }
        }
      </style>
      <title>Confirmación de Servicios - Pampa Austral</title>
    </head>
    <body style="margin: 0; padding: 0; font-family: Arial, Helvetica, sans-serif; background-color: #f4f4f6;">
      <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background-color: #f4f4f6;">
        <tr>
          <td align="center" style="padding: 20px 12px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width: 100%; max-width: 700px; background-color: #ffffff; border: 1px solid #e0e0e6; border-radius: 6px; overflow: hidden;">
              <tr>
                <td style="background-color: #ffffff; padding: 22px 24px 18px; text-align: center; border-bottom: 4px solid #0000b4;">
                  <img src="cid:logo-pampa" width="116" alt="PAMPA AUSTRAL" style="display: block; margin: 0 auto; width: 116px; max-width: 100%; height: auto; border: 0; color: #0000b4; font-size: 18px; font-weight: bold;">
                  <p style="margin: 10px 0 0; color: #555555; font-size: 13px; line-height: 1.5;">
                    Laboratorio Oficial Acreditado INN-CHILE
                  </p>
                </td>
              </tr>
              <tr>
                <td class="content-cell" style="padding: 24px 28px 12px;">
                  <p style="margin: 0; font-size: 16px; color: #000000; line-height: 1.6;">
                    Estimado <strong>${clientName}</strong>,
                  </p>
                </td>
              </tr>
              <tr>
                <td class="content-cell" style="padding: 0 28px 14px;">
                  <p style="margin: 0; font-size: 14px; color: #000000; line-height: 1.6; text-align: left;">
                    Junto con saludar le informamos que con fecha <strong>${fecha}</strong>, a las <strong>${hora}</strong> hrs
                    hemos recibido exitosamente el registro de los servicios realizados en su obra <strong>${projectName}</strong>,
                    ubicada en <strong>${projectLocation}</strong>.
                  </p>
                </td>
              </tr>
              <tr>
                <td class="content-cell" style="padding: 14px 28px 8px;">
                  <p style="margin: 0; font-size: 16px; color: #0000b4; font-weight: bold;">
                    Las Órdenes de Trabajo completadas son:
                  </p>
                </td>
              </tr>
              <tr>
                <td class="content-cell" style="padding: 8px 28px 14px;">
                  <table class="ot-table" width="100%" cellpadding="0" cellspacing="0" style="border-collapse: collapse; border: 1px solid #e0e0e6;">
                    <thead>
                      <tr style="background-color: #0000b4;">
                        <th bgcolor="#0000b4" style="background-color: #0000b4; padding: 12px; color: #ffffff; font-size: 14px; font-weight: bold; text-align: center; border: 1px solid #0000b4; width: 15%;">N°</th>
                        <th bgcolor="#0000b4" style="background-color: #0000b4; padding: 12px; color: #ffffff; font-size: 14px; font-weight: bold; text-align: left; border: 1px solid #0000b4; width: 65%;">Descripción</th>
                        <th bgcolor="#0000b4" style="background-color: #0000b4; padding: 12px; color: #ffffff; font-size: 14px; font-weight: bold; text-align: center; border: 1px solid #0000b4; width: 20%;">Formato</th>
                      </tr>
                    </thead>
                    <tbody>${ordersTableRows}</tbody>
                  </table>
                </td>
              </tr>
              <tr>
                <td class="content-cell" style="padding: 8px 28px 14px;">
                  <div style="background-color: #f4f4f6; border-left: 4px solid #ff0096; padding: 12px; border-radius: 4px;">
                    <p style="margin: 0; font-size: 13px; color: #000000; line-height: 1.6; text-align: left;">
                      Adjunto encontrará órdenes de trabajo digitales en formato PDF. Aquellas que hayan sido
                      emitidas en formato papel, la copia del documento corresponde a la entregada por nuestro
                      Laboratorista en terreno al término del servicio.
                    </p>
                  </div>
                </td>
              </tr>
              <tr>
                <td class="content-cell" style="padding: 8px 28px 14px;">
                  <div style="background-color: #f4f4f6; padding: 14px; border-radius: 8px; border: 1px solid #e0e0e6;">
                    <p style="margin: 0; font-size: 14px; color: #000000; line-height: 1.6;">
                      El servicio fue realizado por nuestro técnico: <strong style="color: #0000b4;">${tecnicoName}</strong>
                      y fue recepcionado conforme por: <strong style="color: #0000b4;">${recepcionName}</strong>
                    </p>
                  </div>
                </td>
              </tr>
              <tr>
                <td class="content-cell" style="padding: 8px 28px 14px;">
                  <p style="margin: 0 0 15px; font-size: 14px; color: #000000; line-height: 1.6; text-align: left;">
                    Ante dudas o consultas sobre este detalle por favor responder este correo con sus observaciones
                    o sírvase llamar al <strong style="color: #0000b4;">+56 42-223 82 90</strong> |
                    <strong style="color: #0000b4;">+56 42-224 02 55</strong> haciendo referencia a su Obra,
                    N° de OT del servicio realizado.
                  </p>
                  <ul style="margin: 15px 0; padding-left: 20px; font-size: 14px; color: #000000; line-height: 1.6;">
                    <li style="margin-bottom: 8px;">
                      Para dudas de <strong>carácter técnico</strong> ya sea de sus servicios o Informes oficiales, favor escribir a
                      <a href="mailto:operaciones@pampaustral.cl" style="color: #0000b4; text-decoration: underline; font-weight: bold;">operaciones@pampaustral.cl</a>
                    </li>
                    <li>
                      Para conocer el <strong>estado de sus Informes Oficiales</strong>, favor escribir a
                      <a href="mailto:info@pampaustral.cl" style="color: #0000b4; text-decoration: underline; font-weight: bold;">info@pampaustral.cl</a>
                    </li>
                  </ul>
                </td>
              </tr>
              <tr>
                <td class="content-cell" style="padding: 14px 28px 8px;">
                  <hr style="border: none; border-top: 2px solid #e0e0e6; margin: 0;">
                </td>
              </tr>
              <tr>
                <td class="content-cell" style="padding: 14px 28px 8px;">
                  <p style="margin: 0 0 5px; font-size: 14px; color: #000000;">Atentamente,</p>
                  <p style="margin: 5px 0; font-size: 16px; color: #0000b4; font-weight: bold;">Laboratorio Pampa Austral Ltda.</p>
                  <p style="margin: 5px 0; font-size: 13px; color: #555555; font-style: italic;">Laboratorio Oficial Acreditado INN-CHILE</p>
                  <p style="margin: 10px 0 0;">
                    <a href="https://www.pampaustral.cl" style="color: #0000b4; text-decoration: underline; font-size: 14px; font-weight: bold;">www.pampaustral.cl</a>
                  </p>
                </td>
              </tr>
              <tr>
                <td class="content-cell" style="padding: 14px 28px 24px;">
                  <div style="background-color: #f4f4f6; border-left: 4px solid #0000b4; padding: 14px; border-radius: 4px;">
                    <p style="margin: 0 0 12px; font-size: 12px; color: #555555; line-height: 1.6; text-align: left;">
                      <strong>Nota 1:</strong> Los resultados y/o emisión de Informes Oficiales serán entregados contra pago de facturas asociadas al servicio.
                    </p>
                    <p style="margin: 12px 0; font-size: 12px; color: #555555; line-height: 1.6; text-align: left;">
                      <strong>Nota 2:</strong> Recibido el Informe Oficial, el cliente tiene un plazo de <strong>48 horas hábiles</strong> para efectuar observaciones,
                      transcurrido dicho plazo y si no se reciben observaciones, dicho documento se dará por aprobado.
                    </p>
                    <p style="margin: 12px 0 0; font-size: 12px; color: #555555; line-height: 1.6; text-align: left;">
                      <strong>Nota 3:</strong> Para Estudios de Mecánica de suelo, una vez recibido, el cliente tiene un plazo de <strong>3 meses</strong>
                      para efectuar observaciones, transcurrido dicho plazo y si no se reciben observaciones, dicho documento se dará por aprobado.
                    </p>
                  </div>
                </td>
              </tr>
              <tr>
                <td class="content-cell" style="padding: 0 28px 16px; background-color: #ffffff; text-align: center;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: collapse;">
                    <tr>
                      <td style="border-top: 2px solid #ff0096; padding-top: 12px; text-align: center;">
                        <p style="margin: 0 0 6px; font-size: 16px; font-weight: bold; line-height: 1.5; color: #0000b4;">
                          Descubrir <span style="color: #ff0096;">&bull;</span> Proyectar <span style="color: #ff0096;">&bull;</span> Concretar
                        </p>
                        <p style="margin: 0; font-size: 10px; color: #333333; line-height: 1.5;">
                          <span style="white-space: nowrap;">Calle Santa Blanca N&deg; 51, Chill&aacute;n - Chile</span> &nbsp;|&nbsp;
                          <span style="white-space: nowrap;"><a href="tel:+56422238290" style="color: #333333; text-decoration: none;">42-223 82 90</a> / <a href="tel:+56422240255" style="color: #333333; text-decoration: none;">42-224 02 55</a></span> &nbsp;|&nbsp;
                          <a href="mailto:contacto@pampaustral.cl" style="color: #0000b4; text-decoration: underline; white-space: nowrap;">contacto@pampaustral.cl</a>
                        </p>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
              <tr>
                <td style="background-color: #f4f4f6; padding: 16px 28px; text-align: center; border-top: 1px solid #e0e0e6;">
                  <p style="margin: 0 0 5px; font-size: 12px; color: #555555;">
                    &copy; Laboratorio Pampa Austral Ltda. Todos los derechos reservados.
                  </p>
                  <p style="margin: 5px 0 0; font-size: 11px; color: #555555;">
                    Este es un email automático. Si recibió este correo por error favor ignorar.
                  </p>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </body>
    </html>`
}
