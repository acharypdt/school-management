import { AdmissionLead, SchoolConfig } from '../rules/tenant-rules';
import { buildSchoolWhatsAppNotification, toDateKey } from './pragya-engine';

export function getInitialSchools(): SchoolConfig[] {
  return [
    {
      subdomain: 'vidyamandir',
      displayNameHi: 'विद्या मंदिर सीनियर सेकेंडरी स्कूल',
      displayNameEn: 'Vidya Mandir Senior Secondary School',
      cityHi: 'जयपुर, राजस्थान',
      cityEn: 'Jaipur, Rajasthan',
      whatsappNumber: '919829011223',
      adminPin: '1234',
      adminEmail: 'principal@vidyamandir.edu.in',
      classes: [
        'नर्सरी (Nursery)',
        'केजी (KG)',
        'कक्षा 1 (Class 1)',
        'कक्षा 3 (Class 3)',
        'कक्षा 6 (Class 6)',
        'कक्षा 9 (Class 9)',
        'कक्षा 11 - विज्ञान (Class 11 Science)',
      ],
      visibleFields: {
        studentName: true,
        parentName: true,
        phone: true,
        className: true,
        message: true,
      },
      features: {
        admissionInquiry: true,
        whatsappNotification: true,
        referenceStatusLookup: true,
      },
      createdAt: '2026-01-10T09:00:00.000Z',
    },
    {
      subdomain: 'sunrise',
      displayNameHi: 'सनराइज इंटरनेशनल एकेडमी',
      displayNameEn: 'Sunrise International Academy',
      cityHi: 'भोपाल, मध्य प्रदेश',
      cityEn: 'Bhopal, Madhya Pradesh',
      whatsappNumber: '919425066778',
      adminPin: '5678',
      adminEmail: 'admin@sunriseacademy.edu.in',
      classes: [
        'प्लेग्रुप (Playgroup)',
        'कक्षा 1 (Class 1)',
        'कक्षा 5 (Class 5)',
        'कक्षा 8 (Class 8)',
        'कक्षा 10 (Class 10)',
        'कक्षा 11 - कॉमर्स (Class 11 Commerce)',
      ],
      visibleFields: {
        studentName: true,
        parentName: true,
        phone: true,
        className: true,
        message: true,
      },
      features: {
        admissionInquiry: true,
        whatsappNotification: true,
        referenceStatusLookup: true,
      },
      createdAt: '2026-01-15T09:00:00.000Z',
    },
    {
      subdomain: 'takshashila',
      displayNameHi: 'तक्षशिला विद्यापीठ',
      displayNameEn: 'Takshashila Vidyapeeth',
      cityHi: 'लखनऊ, उत्तर प्रदेश',
      cityEn: 'Lucknow, Uttar Pradesh',
      whatsappNumber: '919935044556',
      adminPin: '9012',
      adminEmail: 'principal@takshashila.edu.in',
      classes: [
        'नर्सरी (Nursery)',
        'कक्षा 1 (Class 1)',
        'कक्षा 4 (Class 4)',
        'कक्षा 7 (Class 7)',
        'कक्षा 9 (Class 9)',
      ],
      visibleFields: {
        studentName: true,
        parentName: true,
        phone: true,
        className: true,
        message: false,
      },
      features: {
        admissionInquiry: true,
        whatsappNotification: true,
        referenceStatusLookup: true,
      },
      createdAt: '2026-02-01T09:00:00.000Z',
    },
  ];
}

export function getInitialLeads(now: Date = new Date()): AdmissionLead[] {
  const schools = getInitialSchools();
  const vidya = schools[0];
  const sunrise = schools[1];
  const takshashila = schools[2];

  const todayIso = now.toISOString();
  const yesterday = new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000).toISOString();
  const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000).toISOString();
  const fiveDaysAgo = new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000).toISOString();
  const tenDaysAgo = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000).toISOString();

  const rawSeeds: Array<{
    id: string;
    referenceNumber: string;
    school: SchoolConfig;
    studentName: string;
    parentName: string;
    phone: string;
    className: string;
    message: string;
    status: AdmissionLead['status'];
    notes: string;
    createdAt: string;
  }> = [
    // स्कूल 1: विद्या मंदिर (vidyamandir)
    {
      id: 'lead_vidyamandir_101',
      referenceNumber: 'PM-VIDY-261203-1042',
      school: vidya,
      studentName: 'अन्विता वर्मा (Anvita Verma)',
      parentName: 'दिनेश वर्मा (Dinesh Verma)',
      phone: '9829145210',
      className: 'कक्षा 6 (Class 6)',
      message: 'सत्र 2026-27 के लिए प्रवेश प्रक्रिया और साक्षात्कार की तिथि जानना चाहते हैं।',
      status: 'NEW',
      notes: 'आज सुबह इन्क्वायरी प्राप्त हुई, दोपहर 2 बजे कॉल करना है।',
      createdAt: todayIso,
    },
    {
      id: 'lead_vidyamandir_102',
      referenceNumber: 'PM-VIDY-261203-1089',
      school: vidya,
      studentName: 'विहान जोशी (Vihaan Joshi)',
      parentName: 'कविता जोशी (Kavita Joshi)',
      phone: '9414088321',
      className: 'नर्सरी (Nursery)',
      message: 'नर्सरी में प्रवेश के लिए आयु सीमा और आवश्यक दस्तावेजों की जानकारी चाहिए।',
      status: 'CONTACTED',
      notes: 'अभिभावक से बात हुई, शनिवार को स्कूल कैंपस विज़िट के लिए आएंगे।',
      createdAt: todayIso,
    },
    {
      id: 'lead_vidyamandir_103',
      referenceNumber: 'PM-VIDY-261201-2140',
      school: vidya,
      studentName: 'प्रियांशु राठौड़ (Priyanshu Rathore)',
      parentName: 'महेंद्र सिंह राठौड़ (Mahendra Rathore)',
      phone: '9784512390',
      className: 'कक्षा 11 - विज्ञान (Class 11 Science)',
      message: 'कक्षा 10 में 94% अंक अपेक्षित हैं, विज्ञान संकाय में प्रवेश चाहिए।',
      status: 'VISITED',
      notes: 'प्रयोगशाला और कैंपस विज़िट पूर्ण। अभिभावक संतुष्ट हैं, कल फॉर्म जमा करेंगे।',
      createdAt: yesterday,
    },
    {
      id: 'lead_vidyamandir_104',
      referenceNumber: 'PM-VIDY-261129-3310',
      school: vidya,
      studentName: 'सौम्या अग्रवाल (Saumya Agarwal)',
      parentName: 'संजय अग्रवाल (Sanjay Agarwal)',
      phone: '9828077654',
      className: 'कक्षा 1 (Class 1)',
      message: 'प्रवेश फॉर्म और दस्तावेज सत्यापन के लिए समय चाहिए।',
      status: 'ADMITTED',
      notes: 'सभी दस्तावेज सत्यापित। कक्षा 1-अ में प्रवेश कन्फर्म किया गया।',
      createdAt: threeDaysAgo,
    },
    {
      id: 'lead_vidyamandir_105',
      referenceNumber: 'PM-VIDY-261123-4190',
      school: vidya,
      studentName: 'रोहन मीणा (Rohan Meena)',
      parentName: 'कमलेश मीणा (Kamlesh Meena)',
      phone: '9928311450',
      className: 'कक्षा 9 (Class 9)',
      message: 'पिछले स्कूल से टीसी मिल गई है, प्रवेश के संबंध में संपर्क करें।',
      status: 'LOST',
      notes: 'परिवार का दूसरे शहर में स्थानांतरण हो गया है।',
      createdAt: tenDaysAgo,
    },

    // स्कूल 2: सनराइज इंटरनेशनल एकेडमी (sunrise) - पूरी तरह अलग टेनेंट डेटा
    {
      id: 'lead_sunrise_201',
      referenceNumber: 'PM-SUNR-261203-5012',
      school: sunrise,
      studentName: 'आदित्य तिवारी (Aditya Tiwari)',
      parentName: 'आलोक तिवारी (Alok Tiwari)',
      phone: '9425199011',
      className: 'कक्षा 5 (Class 5)',
      message: 'भोपाल कैंपस में कक्षा 5 के लिए सीट उपलब्धता की जानकारी चाहिए।',
      status: 'NEW',
      notes: 'नई ऑनलाइन इन्क्वायरी - काउंसलर को असाइन की गई।',
      createdAt: todayIso,
    },
    {
      id: 'lead_sunrise_202',
      referenceNumber: 'PM-SUNR-261130-5421',
      school: sunrise,
      studentName: 'इशिता दुबे (Ishita Dubey)',
      parentName: 'नीरज दुबे (Neeraj Dubey)',
      phone: '9893044512',
      className: 'कक्षा 11 - कॉमर्स (Class 11 Commerce)',
      message: 'कॉमर्स स्ट्रीम में एडमिशन के लिए काउंसलिंग समय बताएं।',
      status: 'ADMITTED',
      notes: 'प्रिंसिपल मैडम के साथ इंटरव्यू के बाद एडमिशन पूर्ण।',
      createdAt: fiveDaysAgo,
    },

    // स्कूल 3: तक्षशिला विद्यापीठ (takshashila)
    {
      id: 'lead_takshashila_301',
      referenceNumber: 'PM-TAKS-261203-7011',
      school: takshashila,
      studentName: 'रुद्रांश मिश्रा (Rudransh Mishra)',
      parentName: 'अभिषेक मिश्रा (Abhishek Mishra)',
      phone: '9935188720',
      className: 'कक्षा 4 (Class 4)',
      message: '',
      status: 'VISITED',
      notes: 'अभिभावक ने स्कूल का भ्रमण किया।',
      createdAt: todayIso,
    },
  ];

  return rawSeeds.map((item) => {
    const wa = buildSchoolWhatsAppNotification(item.school, {
      referenceNumber: item.referenceNumber,
      studentName: item.studentName,
      parentName: item.parentName,
      phone: item.phone,
      className: item.className,
      message: item.message,
    });

    return {
      id: item.id,
      referenceNumber: item.referenceNumber,
      schoolSubdomain: item.school.subdomain,
      studentName: item.studentName,
      parentName: item.parentName,
      phone: item.phone,
      className: item.className,
      message: item.message,
      status: item.status,
      notes: item.notes,
      whatsappNotified: true,
      whatsappMessageText: wa.messageText,
      whatsappUrl: wa.whatsappUrl,
      createdAt: item.createdAt,
      updatedAt: item.createdAt,
    };
  });
}
