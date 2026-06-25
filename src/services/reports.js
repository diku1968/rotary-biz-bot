const PDFDocument = require('pdfkit');
const ExcelJS = require('exceljs');

/**
 * Generates a PDF Member Directory report
 * @param {Array} members 
 * @returns {Promise<Buffer>}
 */
function generateDirectoryPDF(members) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 50, size: 'A4' });
      const buffers = [];
      
      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', reject);

      // --- Header Block ---
      doc.rect(0, 0, doc.page.width, 100).fill('#1A365D');
      doc.fillColor('#FFFFFF')
         .fontSize(22)
         .font('Helvetica-Bold')
         .text('ROTARY BIZ HUB', 50, 30);
      doc.fontSize(12)
         .font('Helvetica')
         .text('Official Member Business Directory', 50, 58);
      doc.fontSize(10)
         .text(`Generated: ${new Date().toLocaleDateString()} | Total Members: ${members.length}`, 50, 75, { align: 'right', width: doc.page.width - 100 });

      doc.moveDown(4);
      doc.fillColor('#333333');

      // --- Member Listing ---
      members.forEach((m, idx) => {
        // Check for page overflow
        if (doc.y > 680) {
          doc.addPage();
          // Draw mini header on next page
          doc.rect(0, 0, doc.page.width, 40).fill('#1A365D');
          doc.fillColor('#FFFFFF')
             .fontSize(12)
             .font('Helvetica-Bold')
             .text('ROTARY BIZ HUB - Member Directory', 50, 15);
          doc.moveDown(3);
          doc.fillColor('#333333');
        }

        const startY = doc.y;

        // Index and Name
        doc.fontSize(11)
           .font('Helvetica-Bold')
           .fillColor('#1A365D')
           .text(`${idx + 1}. ${m.full_name} (${m.member_id})`, 50, startY);

        doc.fontSize(9)
           .font('Helvetica')
           .fillColor('#555555')
           .text(`Role: ${m.role} | Status: ${m.status.toUpperCase()} | Trust Score: ${m.trust_score || '5.0'}/5.0`, 350, startY);

        doc.fillColor('#333333');
        doc.fontSize(10);
        doc.moveDown(0.2);

        // Grid details
        const detailsX = 65;
        doc.font('Helvetica-Bold').text('Company:', detailsX);
        doc.font('Helvetica').text(m.company_name, detailsX + 90, doc.y - 12);
        
        doc.font('Helvetica-Bold').text('Category:', detailsX);
        doc.font('Helvetica').text(m.business_category || 'N/A', detailsX + 90, doc.y - 12);

        doc.font('Helvetica-Bold').text('City:', detailsX);
        doc.font('Helvetica').text(m.city, detailsX + 90, doc.y - 12);

        doc.font('Helvetica-Bold').text('Contact details:', detailsX);
        doc.font('Helvetica').text(`${m.mobile_number} | ${m.email}`, detailsX + 90, doc.y - 12);

        doc.font('Helvetica-Bold').text('Products:', detailsX);
        doc.font('Helvetica').text(m.products, detailsX + 90, doc.y - 12, { width: doc.page.width - detailsX - 110 });

        doc.font('Helvetica-Bold').text('Services:', detailsX);
        doc.font('Helvetica').text(m.services, detailsX + 90, doc.y - 12, { width: doc.page.width - detailsX - 110 });

        doc.moveDown(0.8);
        
        // Draw separator line
        doc.strokeColor('#E2E8F0')
           .lineWidth(1)
           .moveTo(50, doc.y)
           .lineTo(doc.page.width - 50, doc.y)
           .stroke();

        doc.moveDown(0.8);
      });

      // Footer
      const pages = doc.bufferedPageRange();
      for (let i = 0; i < pages.count; i++) {
        doc.switchToPage(i);
        doc.fontSize(8)
           .fillColor('#A0AEC0')
           .text(
             `Page ${i + 1} of ${pages.count} - Rotary Biz Hub Bot Motto: Know Each Other • Refer Each Other • Grow Together`,
             50,
             doc.page.height - 30,
             { align: 'center', width: doc.page.width - 100 }
           );
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Generates a Referrals Report in Excel format
 * @param {Array} referrals 
 * @returns {Promise<Buffer>}
 */
async function generateReferralsExcel(referrals) {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Referrals Report');

  // Define Columns
  worksheet.columns = [
    { header: 'Referral ID', key: 'id', width: 36 },
    { header: 'Referrer Name', key: 'referrer_name', width: 20 },
    { header: 'Referee Name', key: 'referee_name', width: 20 },
    { header: 'Customer Name', key: 'customer_name', width: 20 },
    { header: 'Customer Mobile', key: 'customer_mobile', width: 15 },
    { header: 'Requirement Details', key: 'details', width: 35 },
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Business Generated', key: 'business_generated', width: 20 },
    { header: 'Date Created', key: 'created_at', width: 20 }
  ];

  // Add Data
  referrals.forEach(ref => {
    worksheet.addRow({
      id: ref.id,
      referrer_name: ref.referrer ? ref.referrer.full_name : 'Deleted Member',
      referee_name: ref.referee ? ref.referee.full_name : 'Deleted Member',
      customer_name: ref.customer_name,
      customer_mobile: ref.customer_mobile,
      details: ref.requirement_details,
      status: ref.status.toUpperCase(),
      business_generated: Number(ref.business_generated || 0),
      created_at: new Date(ref.created_at).toLocaleDateString()
    });
  });

  // Apply Styling
  styleWorksheet(worksheet);
  
  // Format business generated column as Currency
  worksheet.getColumn('business_generated').numFmt = '$#,##0.00';

  return await workbook.xlsx.writeBuffer();
}

/**
 * Generates a Requirements Report in Excel format
 * @param {Array} requirements 
 * @returns {Promise<Buffer>}
 */
async function generateRequirementsExcel(requirements) {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Requirements Report');

  worksheet.columns = [
    { header: 'Requirement ID', key: 'id', width: 36 },
    { header: 'Posted By', key: 'posted_by', width: 20 },
    { header: 'Company', key: 'company', width: 20 },
    { header: 'Title', key: 'title', width: 25 },
    { header: 'Description', key: 'description', width: 40 },
    { header: 'Category', key: 'category', width: 20 },
    { header: 'Budget', key: 'budget', width: 15 },
    { header: 'Required Date', key: 'required_date', width: 15 },
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Date Posted', key: 'created_at', width: 20 }
  ];

  requirements.forEach(req => {
    worksheet.addRow({
      id: req.id,
      posted_by: req.members ? req.members.full_name : 'Deleted Member',
      company: req.members ? req.members.company_name : 'N/A',
      title: req.title,
      description: req.description,
      category: req.category,
      budget: req.budget || 'N/A',
      required_date: new Date(req.required_date).toLocaleDateString(),
      status: req.status.toUpperCase(),
      created_at: new Date(req.created_at).toLocaleDateString()
    });
  });

  styleWorksheet(worksheet);

  return await workbook.xlsx.writeBuffer();
}

/**
 * Generates Business Generated Report in Excel format (won referrals statistics)
 * @param {Array} wonReferrals 
 * @returns {Promise<Buffer>}
 */
async function generateBusinessGeneratedExcel(wonReferrals) {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Business Generated');

  worksheet.columns = [
    { header: 'Referral ID', key: 'id', width: 36 },
    { header: 'Referrer (Giver)', key: 'referrer', width: 20 },
    { header: 'Referee (Receiver)', key: 'referee', width: 20 },
    { header: 'Customer Name', key: 'customer', width: 20 },
    { header: 'Details', key: 'details', width: 30 },
    { header: 'Business Value', key: 'value', width: 20 },
    { header: 'Completion Date', key: 'date', width: 20 }
  ];

  let totalBiz = 0;
  wonReferrals.forEach(ref => {
    const val = Number(ref.business_generated || 0);
    totalBiz += val;
    worksheet.addRow({
      id: ref.id,
      referrer: ref.referrer ? ref.referrer.full_name : 'Deleted Member',
      referee: ref.referee ? ref.referee.full_name : 'Deleted Member',
      customer: ref.customer_name,
      details: ref.requirement_details,
      value: val,
      date: new Date(ref.created_at).toLocaleDateString()
    });
  });

  // Add Total Row
  worksheet.addRow({});
  const totalRow = worksheet.addRow({
    customer: 'TOTAL BUSINESS GENERATED',
    value: totalBiz
  });
  totalRow.font = { bold: true };
  totalRow.getCell('value').fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFE6FFFA' }
  };

  styleWorksheet(worksheet);
  worksheet.getColumn('value').numFmt = '$#,##0.00';

  return await workbook.xlsx.writeBuffer();
}

/**
 * Helper to apply styling to Excel Worksheets
 */
function styleWorksheet(worksheet) {
  // Title / Header Row Styling
  const headerRow = worksheet.getRow(1);
  headerRow.font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1A365D' } // Rotary dark blue
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  headerRow.height = 28;

  // Grid border lines
  worksheet.eachRow((row, rowNumber) => {
    row.eachCell(cell => {
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E0' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E0' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E0' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E0' } }
      };
      if (rowNumber > 1 && cell.value && !row.font?.bold) {
        cell.font = { name: 'Arial', size: 10 };
      }
    });
  });
}

module.exports = {
  generateDirectoryPDF,
  generateReferralsExcel,
  generateRequirementsExcel,
  generateBusinessGeneratedExcel
};
