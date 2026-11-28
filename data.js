var schemes = [
  {
    id: 1,
    name: "PM Vidyalakshmi Scholarship",
    ministry: "Ministry of Education",
    category: "Education",
    description: "Financial assistance for meritorious students from economically weaker sections pursuing higher education.",
    eligibility: {
      maxIncome: 800000,
      education: ["12th", "UG", "PG"],
      gender: "All",
      categories: ["General", "SC", "ST", "OBC", "EWS"],
      minAge: 16,
      maxAge: 35
    },
    benefit: "Up to ₹1,00,000 per year",
    documents: ["Aadhaar Card", "Income Certificate", "Marksheets", "Bank Passbook", "Caste Certificate (if applicable)"],
    link: "https://www.vidyalakshmi.co.in/"
  },
  {
    id: 2,
    name: "Post Matric Scholarship for SC Students",
    ministry: "Ministry of Social Justice",
    category: "SC/ST/OBC",
    description: "Scholarship for SC students studying at post-matriculation level to support their education expenses.",
    eligibility: {
      maxIncome: 250000,
      education: ["12th", "UG", "PG", "PhD"],
      gender: "All",
      categories: ["SC"],
      minAge: 15,
      maxAge: 40
    },
    benefit: "Full tuition fee + ₹1,200/month maintenance",
    documents: ["Caste Certificate", "Income Certificate", "Aadhaar Card", "Marksheets", "Fee Receipt"],
    link: "https://scholarships.gov.in/"
  },
  {
    id: 3,
    name: "Pre Matric Scholarship for ST Students",
    ministry: "Ministry of Tribal Affairs",
    category: "SC/ST/OBC",
    description: "Financial support for ST students studying in classes 9th and 10th.",
    eligibility: {
      maxIncome: 200000,
      education: ["10th"],
      gender: "All",
      categories: ["ST"],
      minAge: 13,
      maxAge: 18
    },
    benefit: "₹3,500 per year + ₹600/month hostel allowance",
    documents: ["Tribal Certificate", "Income Certificate", "Aadhaar Card", "School ID"],
    link: "https://scholarships.gov.in/"
  },
  {
    id: 4,
    name: "Pragati Scholarship for Girls",
    ministry: "AICTE",
    category: "Women",
    description: "Encourages girls to pursue technical education by providing financial support for degree/diploma courses.",
    eligibility: {
      maxIncome: 800000,
      education: ["UG"],
      gender: "Female",
      categories: ["General", "SC", "ST", "OBC", "EWS"],
      minAge: 17,
      maxAge: 30
    },
    benefit: "₹50,000 per year for up to 4 years",
    documents: ["Aadhaar Card", "Income Certificate", "Admission Letter", "Marksheets", "Bank Account"],
    link: "https://www.aicte-india.org/"
  },
  {
    id: 5,
    name: "Central Sector Scheme of Scholarships",
    ministry: "Ministry of Education",
    category: "Education",
    description: "Merit-based scholarship for students scoring above 80th percentile in class 12th board exams.",
    eligibility: {
      maxIncome: 450000,
      education: ["UG", "PG"],
      gender: "All",
      categories: ["General", "SC", "ST", "OBC", "EWS"],
      minAge: 17,
      maxAge: 32
    },
    benefit: "₹10,000-₹20,000 per year",
    documents: ["Board Marksheet", "Income Certificate", "Aadhaar Card", "College Admission Proof"],
    link: "https://scholarships.gov.in/"
  },
  {
    id: 6,
    name: "Begum Hazrat Mahal National Scholarship",
    ministry: "Maulana Azad Education Foundation",
    category: "Minority",
    description: "Scholarship for meritorious girls belonging to minority communities studying in classes 9th to 12th.",
    eligibility: {
      maxIncome: 200000,
      education: ["10th", "12th"],
      gender: "Female",
      categories: ["Minority"],
      minAge: 13,
      maxAge: 20
    },
    benefit: "₹5,000 - ₹6,000 per year",
    documents: ["Minority Certificate", "Income Certificate", "Aadhaar Card", "Marksheets"],
    link: "https://bhmnsmaef.org/"
  },
  {
    id: 7,
    name: "PM-KISAN Samman Nidhi",
    ministry: "Ministry of Agriculture",
    category: "Farmer",
    description: "Direct income support of ₹6,000 per year to small and marginal farmer families.",
    eligibility: {
      maxIncome: 500000,
      education: ["10th", "12th", "UG", "PG", "PhD", "None"],
      gender: "All",
      categories: ["General", "SC", "ST", "OBC", "EWS"],
      minAge: 18,
      maxAge: 70
    },
    benefit: "₹6,000 per year (₹2,000 every 4 months)",
    documents: ["Aadhaar Card", "Land Records", "Bank Account", "State Farmer ID"],
    link: "https://pmkisan.gov.in/"
  },
  {
    id: 8,
    name: "Startup India Seed Fund Scheme",
    ministry: "DPIIT",
    category: "Startup",
    description: "Financial assistance for startups for proof of concept, prototype development, and market entry.",
    eligibility: {
      maxIncome: 10000000,
      education: ["UG", "PG", "PhD"],
      gender: "All",
      categories: ["General", "SC", "ST", "OBC", "EWS"],
      minAge: 21,
      maxAge: 50
    },
    benefit: "Up to ₹50,00,000",
    documents: ["DPIIT Recognition", "Business Plan", "PAN Card", "Incorporation Certificate"],
    link: "https://seedfund.startupindia.gov.in/"
  },
  {
    id: 9,
    name: "Sukanya Samriddhi Yojana",
    ministry: "Ministry of Finance",
    category: "Women",
    description: "Savings scheme for the girl child offering high interest rate and tax benefits.",
    eligibility: {
      maxIncome: 99999999,
      education: ["10th", "12th", "UG", "PG", "PhD", "None"],
      gender: "Female",
      categories: ["General", "SC", "ST", "OBC", "EWS"],
      minAge: 0,
      maxAge: 10
    },
    benefit: "8.2% annual interest + tax exemption",
    documents: ["Birth Certificate", "Parent's Aadhaar & PAN", "Address Proof"],
    link: "https://www.india.gov.in/"
  },
  {
    id: 10,
    name: "PM Ujjwala Yojana",
    ministry: "Ministry of Petroleum",
    category: "Welfare",
    description: "Free LPG connections to women from BPL households to reduce health hazards from cooking with fossil fuels.",
    eligibility: {
      maxIncome: 200000,
      education: ["10th", "12th", "UG", "PG", "PhD", "None"],
      gender: "Female",
      categories: ["General", "SC", "ST", "OBC", "EWS"],
      minAge: 18,
      maxAge: 65,
      bplOnly: true
    },
    benefit: "Free LPG connection + first refill",
    documents: ["Aadhaar Card", "BPL Ration Card", "Bank Account", "Address Proof"],
    link: "https://www.pmujjwalayojana.com/"
  },
  {
    id: 11,
    name: "National Means-cum-Merit Scholarship",
    ministry: "Ministry of Education",
    category: "Education",
    description: "Scholarship for meritorious students from economically weaker sections to reduce dropout rate at class 8.",
    eligibility: {
      maxIncome: 350000,
      education: ["10th", "12th"],
      gender: "All",
      categories: ["General", "SC", "ST", "OBC", "EWS"],
      minAge: 13,
      maxAge: 20
    },
    benefit: "₹12,000 per year (class 9 to 12)",
    documents: ["Income Certificate", "Aadhaar Card", "Marksheets", "School Verification"],
    link: "https://scholarships.gov.in/"
  },
  {
    id: 12,
    name: "Indira Gandhi National Disability Pension",
    ministry: "Ministry of Rural Development",
    category: "Welfare",
    description: "Monthly pension for persons with severe disabilities living below poverty line.",
    eligibility: {
      maxIncome: 200000,
      education: ["10th", "12th", "UG", "PG", "PhD", "None"],
      gender: "All",
      categories: ["General", "SC", "ST", "OBC", "EWS"],
      minAge: 18,
      maxAge: 79,
      disabilityOnly: true
    },
    benefit: "₹300/month (Center) + State contribution",
    documents: ["Disability Certificate (40%+)", "BPL Card", "Aadhaar Card", "Bank Account"],
    link: "https://nsap.nic.in/"
  },
  {
    id: 13,
    name: "PM Scholarship for Wards of Ex-Servicemen",
    ministry: "Ministry of Defence",
    category: "Education",
    description: "Scholarship for wards and widows of ex-servicemen for professional degree courses.",
    eligibility: {
      maxIncome: 99999999,
      education: ["UG", "PG"],
      gender: "All",
      categories: ["General", "SC", "ST", "OBC", "EWS"],
      minAge: 17,
      maxAge: 28
    },
    benefit: "₹30,000/year (Boys), ₹36,000/year (Girls)",
    documents: ["Ex-Serviceman ID", "Aadhaar Card", "Marksheets", "Admission Proof"],
    link: "https://ksb.gov.in/"
  },
  {
    id: 14,
    name: "Maulana Azad National Fellowship",
    ministry: "Ministry of Minority Affairs",
    category: "Minority",
    description: "Fellowship for minority students to pursue M.Phil and PhD in various fields.",
    eligibility: {
      maxIncome: 600000,
      education: ["PG", "PhD"],
      gender: "All",
      categories: ["Minority"],
      minAge: 20,
      maxAge: 40
    },
    benefit: "₹31,000/month (JRF) to ₹35,000/month (SRF)",
    documents: ["Minority Certificate", "NET/JRF Qualification", "Admission Letter", "Income Certificate"],
    link: "https://scholarships.gov.in/"
  },
  {
    id: 15,
    name: "National Apprenticeship Promotion Scheme",
    ministry: "Ministry of Skill Development",
    category: "Education",
    description: "Government shares 25% of stipend paid to apprentices to encourage skill training in industries.",
    eligibility: {
      maxIncome: 99999999,
      education: ["10th", "12th", "UG"],
      gender: "All",
      categories: ["General", "SC", "ST", "OBC", "EWS"],
      minAge: 16,
      maxAge: 30
    },
    benefit: "₹1,500/month stipend support",
    documents: ["Aadhaar Card", "Education Certificate", "Apprenticeship Contract", "Bank Account"],
    link: "https://www.apprenticeshipindia.gov.in/"
  }
];