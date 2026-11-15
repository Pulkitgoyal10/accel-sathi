import fs from "fs";
import path from "path";

export interface ExtractedField {
  value: string;
  confidence: number;
}

export interface SpecimenKycExtracted {
  applicantId: string;
  tradeName: string;
  documents: {
    gst_certificate: {
      present: boolean;
      filename: string | null;
      fields: {
        gstin: ExtractedField;
        legalName: ExtractedField;
        tradeName: ExtractedField;
        constitution: ExtractedField;
        address: ExtractedField;
        pincode: ExtractedField;
        registrationDate: ExtractedField;
        type: ExtractedField;
      };
    };
    udyam_certificate: {
      present: boolean;
      filename: string | null;
      fields: {
        udyamNumber: ExtractedField;
        enterpriseName: ExtractedField;
        majorActivity: ExtractedField;
        city: ExtractedField;
        state: ExtractedField;
        registrationDate: ExtractedField;
      };
    };
    signatory_id: {
      present: boolean;
      filename: string | null;
      fields: {
        signatoryName: ExtractedField;
        designation: ExtractedField;
        forBusiness: ExtractedField;
        idType: ExtractedField;
        idNumber: ExtractedField;
        validTill: ExtractedField;
      };
    };
    address_proof: {
      present: boolean;
      filename: string | null;
      fields: {
        issuer: ExtractedField;
        consumerNo: ExtractedField;
        billedTo: ExtractedField;
        address: ExtractedField;
        pincode: ExtractedField;
        billDate: ExtractedField;
        amountDue: ExtractedField;
      };
    };
  };
}

const extractedData: Record<string, SpecimenKycExtracted> = {
  K01: {
    applicantId: "K01",
    tradeName: "Vindhya Tours & Travels",
    documents: {
      gst_certificate: {
        present: true,
        filename: "K01_gst_certificate.png",
        fields: {
          gstin: { value: "37IHKXV5167L1ZS", confidence: 0.98 },
          legalName: { value: "Neha Kaur (Prop. Vindhya Tours & Travels)", confidence: 0.98 },
          tradeName: { value: "Vindhya Tours & Travels", confidence: 0.98 },
          constitution: { value: "Proprietorship", confidence: 0.98 },
          address: { value: "Shop/Unit 1, Tech Park Road, Visakhapatnam, Andhra Pradesh - 118383", confidence: 0.95 },
          pincode: { value: "118383", confidence: 0.98 },
          registrationDate: { value: "2025-06-07", confidence: 0.98 },
          type: { value: "Regular", confidence: 0.98 }
        }
      },
      udyam_certificate: {
        present: true,
        filename: "K01_udyam_certificate.png",
        fields: {
          udyamNumber: { value: "", confidence: 0.0 }, // BLANK on image
          enterpriseName: { value: "Vindhya Tours & Travels", confidence: 0.96 },
          majorActivity: { value: "Services", confidence: 0.98 },
          city: { value: "Visakhapatnam", confidence: 0.98 },
          state: { value: "Andhra Pradesh", confidence: 0.98 },
          registrationDate: { value: "2024-03-24", confidence: 0.98 }
        }
      },
      signatory_id: {
        present: true,
        filename: "K01_signatory_id.png",
        fields: {
          signatoryName: { value: "Neha Kaur", confidence: 0.99 },
          designation: { value: "Office admin", confidence: 0.99 },
          forBusiness: { value: "Vindhya Tours & Travels", confidence: 0.99 },
          idType: { value: "Authorised Signatory ID", confidence: 0.99 },
          idNumber: { value: "SYN-ID-346190", confidence: 0.99 },
          validTill: { value: "2028-03-26", confidence: 0.99 }
        }
      },
      address_proof: {
        present: true,
        filename: "K01_address_proof.png",
        fields: {
          issuer: { value: "Electricity Bill (Fictional utility)", confidence: 0.99 },
          consumerNo: { value: "9485717625", confidence: 0.99 },
          billedTo: { value: "Vindhya Tours & Travels", confidence: 0.98 },
          address: { value: "Shop/Unit 1, Tech Park Road, Visakhapatnam, Andhra Pradesh - 118383", confidence: 0.97 },
          pincode: { value: "118383", confidence: 0.98 },
          billDate: { value: "2026-06-26", confidence: 0.98 },
          amountDue: { value: "27071", confidence: 0.98 }
        }
      }
    }
  },
  K02: {
    applicantId: "K02",
    tradeName: "Harmony Dental Care",
    documents: {
      gst_certificate: {
        present: true,
        filename: "K02_gst_certificate.png",
        fields: {
          // Document is physically rotated ~8 degrees, OCR ambiguity between '0' and 'O'
          gstin: { value: "19E0GXH4115Y1ZL", confidence: 0.72 },
          legalName: { value: "Joseph Shah (Prop. Harmony Dental Care)", confidence: 0.88 },
          tradeName: { value: "Harmony Dental Care", confidence: 0.88 },
          constitution: { value: "Proprietorship", confidence: 0.88 },
          address: { value: "Shop/Unit 199, Station Road, Kolkata, West Bengal - 347550", confidence: 0.82 },
          pincode: { value: "347550", confidence: 0.86 },
          registrationDate: { value: "2022-04-17", confidence: 0.88 },
          type: { value: "Regular", confidence: 0.88 }
        }
      },
      udyam_certificate: {
        present: true,
        filename: "K02_udyam_certificate.png",
        fields: {
          udyamNumber: { value: "UDYAM-WB-00-5053330", confidence: 0.98 },
          enterpriseName: { value: "Harmony Dental Care", confidence: 0.98 },
          majorActivity: { value: "Services", confidence: 0.98 },
          city: { value: "Kolkata", confidence: 0.98 },
          state: { value: "West Bengal", confidence: 0.98 },
          registrationDate: { value: "2023-01-11", confidence: 0.98 }
        }
      },
      signatory_id: {
        present: true,
        filename: "K02_signatory_id.png",
        fields: {
          signatoryName: { value: "Joseph Shah", confidence: 0.99 },
          designation: { value: "Manager", confidence: 0.99 },
          forBusiness: { value: "Harmony Dental Care", confidence: 0.99 },
          idType: { value: "Authorised Signatory ID", confidence: 0.99 },
          idNumber: { value: "SYN-ID-816907", confidence: 0.99 },
          validTill: { value: "2028-09-10", confidence: 0.99 }
        }
      },
      address_proof: {
        present: true,
        filename: "K02_address_proof.png",
        fields: {
          issuer: { value: "Electricity Bill (Fictional utility)", confidence: 0.99 },
          consumerNo: { value: "9790713533", confidence: 0.99 },
          billedTo: { value: "Harmony Dental Care", confidence: 0.98 },
          address: { value: "Shop/Unit 199, Station Road, Kolkata, West Bengal - 347550", confidence: 0.97 },
          pincode: { value: "347550", confidence: 0.98 },
          billDate: { value: "2026-05-22", confidence: 0.98 },
          amountDue: { value: "7077", confidence: 0.98 }
        }
      }
    }
  },
  K03: {
    applicantId: "K03",
    tradeName: "Ganesh Woodcraft",
    documents: {
      gst_certificate: {
        present: true,
        filename: "K03_gst_certificate.png",
        fields: {
          gstin: { value: "27XUIXG0767D1ZP", confidence: 0.99 },
          legalName: { value: "Joseph Singh (Prop. Ganesh Woodcraft)", confidence: 0.99 },
          tradeName: { value: "Ganesh Woodcraft", confidence: 0.99 },
          constitution: { value: "Proprietorship", confidence: 0.99 },
          address: { value: "Shop/Unit 80, Civil Lines, Nagpur, Maharashtra - 411231", confidence: 0.98 },
          pincode: { value: "411231", confidence: 0.99 },
          registrationDate: { value: "2020-02-10", confidence: 0.99 },
          type: { value: "Regular", confidence: 0.99 }
        }
      },
      udyam_certificate: {
        present: true,
        filename: "K03_udyam_certificate.png",
        fields: {
          udyamNumber: { value: "UDYAM-MH-00-9516696", confidence: 0.99 },
          enterpriseName: { value: "Ganesh Woodcraft", confidence: 0.99 },
          majorActivity: { value: "Manufacturing", confidence: 0.99 },
          city: { value: "Nagpur", confidence: 0.99 },
          state: { value: "Maharashtra", confidence: 0.99 },
          registrationDate: { value: "2024-11-21", confidence: 0.99 }
        }
      },
      signatory_id: {
        present: true,
        filename: "K03_signatory_id.png",
        fields: {
          signatoryName: { value: "Joseph Singh", confidence: 0.99 },
          designation: { value: "Owner", confidence: 0.99 },
          forBusiness: { value: "Ganesh Woodcraft", confidence: 0.99 },
          idType: { value: "Authorised Signatory ID", confidence: 0.99 },
          idNumber: { value: "SYN-ID-447889", confidence: 0.99 },
          validTill: { value: "2028-07-04", confidence: 0.99 }
        }
      },
      address_proof: {
        present: true,
        filename: "K03_address_proof.png",
        fields: {
          issuer: { value: "Electricity Bill (Fictional utility)", confidence: 0.99 },
          consumerNo: { value: "3438517928", confidence: 0.99 },
          billedTo: { value: "Ganesh Woodcraft", confidence: 0.99 },
          address: { value: "Shop/Unit 80, Civil Lines, Nagpur, Maharashtra - 411231", confidence: 0.98 },
          pincode: { value: "411231", confidence: 0.99 },
          billDate: { value: "2026-05-30", confidence: 0.98 },
          amountDue: { value: "33615", confidence: 0.98 }
        }
      }
    }
  },
  K04: {
    applicantId: "K04",
    tradeName: "Saffron Dental Care LLP",
    documents: {
      gst_certificate: {
        present: true,
        filename: "K04_gst_certificate.png",
        fields: {
          // Extremely blurred image, low OCR confidence
          gstin: { value: "27PZSXS1936O1ZH", confidence: 0.42 },
          legalName: { value: "Saffron Dental Care LLP", confidence: 0.50 },
          tradeName: { value: "Saffron Dental Care LLP", confidence: 0.50 },
          constitution: { value: "Limited Liability Partnership", confidence: 0.45 },
          address: { value: "Shop/Unit 75, Lake View Colony, Nagpur, Maharashtra - 137452", confidence: 0.45 },
          pincode: { value: "137452", confidence: 0.48 },
          registrationDate: { value: "2020-05-12", confidence: 0.45 },
          type: { value: "Regular", confidence: 0.50 }
        }
      },
      udyam_certificate: {
        present: true,
        filename: "K04_udyam_certificate.png",
        fields: {
          udyamNumber: { value: "UDYAM-MH-00-6131836", confidence: 0.98 },
          enterpriseName: { value: "Saffron Dental Care LLP", confidence: 0.98 },
          majorActivity: { value: "Services", confidence: 0.98 },
          city: { value: "Nagpur", confidence: 0.98 },
          state: { value: "Maharashtra", confidence: 0.98 },
          registrationDate: { value: "2025-05-17", confidence: 0.98 }
        }
      },
      signatory_id: {
        present: true,
        filename: "K04_signatory_id.png",
        fields: {
          signatoryName: { value: "Fatima Pillai", confidence: 0.99 },
          designation: { value: "Partner", confidence: 0.99 },
          forBusiness: { value: "Saffron Dental Care LLP", confidence: 0.99 },
          idType: { value: "Authorised Signatory ID", confidence: 0.99 },
          idNumber: { value: "SYN-ID-609396", confidence: 0.99 },
          validTill: { value: "2028-08-03", confidence: 0.99 }
        }
      },
      address_proof: {
        present: true,
        filename: "K04_address_proof.png",
        fields: {
          issuer: { value: "Electricity Bill (Fictional utility)", confidence: 0.99 },
          consumerNo: { value: "7397844759", confidence: 0.99 },
          billedTo: { value: "Saffron Dental Care LLP", confidence: 0.98 },
          address: { value: "Shop/Unit 75, Lake View Colony, Nagpur, Maharashtra - 137452", confidence: 0.97 },
          pincode: { value: "137452", confidence: 0.98 },
          billDate: { value: "2026-05-28", confidence: 0.98 },
          amountDue: { value: "20713", confidence: 0.98 }
        }
      }
    }
  },
  K05: {
    applicantId: "K05",
    tradeName: "Balaji Realty LLP",
    documents: {
      gst_certificate: {
        present: true,
        filename: "K05_gst_certificate.png",
        fields: {
          gstin: { value: "32TZAXB5481U1Z1", confidence: 0.99 },
          legalName: { value: "Balaji Realty LLP", confidence: 0.99 },
          tradeName: { value: "Balaji Realty LLP", confidence: 0.99 },
          constitution: { value: "Limited Liability Partnership", confidence: 0.99 },
          address: { value: "Shop/Unit 38, Civil Lines, Kochi, Kerala - 752083", confidence: 0.98 },
          pincode: { value: "752083", confidence: 0.99 },
          registrationDate: { value: "2020-07-26", confidence: 0.99 },
          type: { value: "Regular", confidence: 0.99 }
        }
      },
      udyam_certificate: {
        present: false,
        filename: null,
        fields: {
          udyamNumber: { value: "", confidence: 0.0 },
          enterpriseName: { value: "", confidence: 0.0 },
          majorActivity: { value: "", confidence: 0.0 },
          city: { value: "", confidence: 0.0 },
          state: { value: "", confidence: 0.0 },
          registrationDate: { value: "", confidence: 0.0 }
        }
      },
      signatory_id: {
        present: true,
        filename: "K05_signatory_id.png",
        fields: {
          signatoryName: { value: "Anita Shah", confidence: 0.99 },
          designation: { value: "Owner", confidence: 0.99 },
          forBusiness: { value: "Balaji Realty LLP", confidence: 0.99 },
          idType: { value: "Authorised Signatory ID", confidence: 0.99 },
          idNumber: { value: "SYN-ID-587234", confidence: 0.99 },
          validTill: { value: "2029-09-11", confidence: 0.99 }
        }
      },
      address_proof: {
        present: true,
        filename: "K05_address_proof.png",
        fields: {
          issuer: { value: "Electricity Bill (Fictional utility)", confidence: 0.99 },
          consumerNo: { value: "4294969054", confidence: 0.99 },
          billedTo: { value: "Balaji Realty LLP", confidence: 0.98 },
          address: { value: "Shop/Unit 38, Civil Lines, Kochi, Kerala - 752083", confidence: 0.97 },
          pincode: { value: "752083", confidence: 0.98 },
          billDate: { value: "2026-06-11", confidence: 0.98 },
          amountDue: { value: "22425", confidence: 0.98 }
        }
      }
    }
  },
  K06: {
    applicantId: "K06",
    tradeName: "Saffron Unisex Salon",
    documents: {
      gst_certificate: {
        present: true,
        filename: "K06_gst_certificate.png",
        fields: {
          // Document prints invalid checksum GSTIN '08YKZXS8189L1Z0' (registry has '08YKZXS5189L1ZO')
          gstin: { value: "08YKZXS8189L1Z0", confidence: 0.98 },
          legalName: { value: "Pooja Shah (Prop. Saffron Unisex Salon)", confidence: 0.98 },
          tradeName: { value: "Saffron Unisex Salon", confidence: 0.98 },
          constitution: { value: "Proprietorship", confidence: 0.98 },
          address: { value: "Shop/Unit 71, Market Yard, Jaipur, Rajasthan - 194057", confidence: 0.97 },
          pincode: { value: "194057", confidence: 0.98 },
          registrationDate: { value: "2019-09-25", confidence: 0.98 },
          type: { value: "Regular", confidence: 0.98 }
        }
      },
      udyam_certificate: {
        present: true,
        filename: "K06_udyam_certificate.png",
        fields: {
          udyamNumber: { value: "UDYAM-RJ-00-6577157", confidence: 0.98 },
          enterpriseName: { value: "Saffron Unisex Salon", confidence: 0.98 },
          majorActivity: { value: "Services", confidence: 0.98 },
          city: { value: "Jaipur", confidence: 0.98 },
          state: { value: "Rajasthan", confidence: 0.98 },
          registrationDate: { value: "2023-01-24", confidence: 0.98 }
        }
      },
      signatory_id: {
        present: true,
        filename: "K06_signatory_id.png",
        fields: {
          signatoryName: { value: "Pooja Shah", confidence: 0.99 },
          designation: { value: "Owner", confidence: 0.99 },
          forBusiness: { value: "Saffron Unisex Salon", confidence: 0.99 },
          idType: { value: "Authorised Signatory ID", confidence: 0.99 },
          idNumber: { value: "SYN-ID-118354", confidence: 0.99 },
          validTill: { value: "2028-09-15", confidence: 0.99 }
        }
      },
      address_proof: {
        present: true,
        filename: "K06_address_proof.png",
        fields: {
          issuer: { value: "Electricity Bill (Fictional utility)", confidence: 0.99 },
          consumerNo: { value: "9566781101", confidence: 0.99 },
          billedTo: { value: "Saffron Unisex Salon", confidence: 0.98 },
          address: { value: "Shop/Unit 71, Market Yard, Jaipur, Rajasthan - 194057", confidence: 0.97 },
          pincode: { value: "194057", confidence: 0.98 },
          billDate: { value: "2026-06-11", confidence: 0.98 },
          amountDue: { value: "27352", confidence: 0.98 }
        }
      }
    }
  },
  K07: {
    applicantId: "K07",
    tradeName: "Neelgiri Physio Clinic",
    documents: {
      gst_certificate: {
        present: true,
        filename: "K07_gst_certificate.png",
        fields: {
          gstin: { value: "07CPCXN0398P1ZT", confidence: 0.98 },
          // Mismatch: Certificate legal name says 'Shri Physio Clinic', while trade name says 'Neelgiri Physio Clinic'
          legalName: { value: "Neha Banerjee (Prop. Shri Physio Clinic)", confidence: 0.98 },
          tradeName: { value: "Neelgiri Physio Clinic", confidence: 0.98 },
          constitution: { value: "Proprietorship", confidence: 0.98 },
          address: { value: "Shop/Unit 52, Transport Nagar, Delhi, Delhi - 334596", confidence: 0.97 },
          pincode: { value: "334596", confidence: 0.98 },
          registrationDate: { value: "2024-01-13", confidence: 0.98 },
          type: { value: "Regular", confidence: 0.98 }
        }
      },
      udyam_certificate: {
        present: true,
        filename: "K07_udyam_certificate.png",
        fields: {
          udyamNumber: { value: "UDYAM-DL-00-9565547", confidence: 0.98 },
          enterpriseName: { value: "Neelgiri Physio Clinic", confidence: 0.98 },
          majorActivity: { value: "Services", confidence: 0.98 },
          city: { value: "Delhi", confidence: 0.98 },
          state: { value: "Delhi", confidence: 0.98 },
          registrationDate: { value: "2024-07-14", confidence: 0.98 }
        }
      },
      signatory_id: {
        present: true,
        filename: "K07_signatory_id.png",
        fields: {
          signatoryName: { value: "Neha Banerjee", confidence: 0.99 },
          designation: { value: "Manager", confidence: 0.99 },
          forBusiness: { value: "Neelgiri Physio Clinic", confidence: 0.99 },
          idType: { value: "Authorised Signatory ID", confidence: 0.99 },
          idNumber: { value: "SYN-ID-178237", confidence: 0.99 },
          validTill: { value: "2030-05-05", confidence: 0.99 }
        }
      },
      address_proof: {
        present: true,
        filename: "K07_address_proof.png",
        fields: {
          issuer: { value: "Electricity Bill (Fictional utility)", confidence: 0.99 },
          consumerNo: { value: "7545812405", confidence: 0.99 },
          billedTo: { value: "Neelgiri Physio Clinic", confidence: 0.98 },
          address: { value: "Shop/Unit 52, Transport Nagar, Delhi, Delhi - 334596", confidence: 0.97 },
          pincode: { value: "334596", confidence: 0.98 },
          billDate: { value: "2026-07-05", confidence: 0.98 },
          amountDue: { value: "10690", confidence: 0.98 }
        }
      }
    }
  },
  K08: {
    applicantId: "K08",
    tradeName: "Green Leaf Legal Associates",
    documents: {
      gst_certificate: {
        present: true,
        filename: "K08_gst_certificate.png",
        fields: {
          gstin: { value: "24XORXG9365M1Z3", confidence: 0.97 },
          legalName: { value: "Joseph Rao (Prop. Green Leaf Legal Associates)", confidence: 0.98 },
          tradeName: { value: "Green Leaf Legal Associates", confidence: 0.98 },
          constitution: { value: "Proprietorship", confidence: 0.98 },
          address: { value: "Shop/Unit 238, Ring Road, Vadodara, Gujarat - 348176", confidence: 0.97 },
          pincode: { value: "348176", confidence: 0.98 },
          registrationDate: { value: "2018-12-01", confidence: 0.98 },
          type: { value: "Regular", confidence: 0.98 }
        }
      },
      udyam_certificate: {
        present: true,
        filename: "K08_udyam_certificate.png",
        fields: {
          udyamNumber: { value: "UDYAM-GJ-00-8477445", confidence: 0.98 },
          enterpriseName: { value: "Green Leaf Legal Associates", confidence: 0.98 },
          majorActivity: { value: "Services", confidence: 0.98 },
          city: { value: "Vadodara", confidence: 0.98 },
          state: { value: "Gujarat", confidence: 0.98 },
          registrationDate: { value: "2022-11-12", confidence: 0.98 }
        }
      },
      signatory_id: {
        present: true,
        filename: "K08_signatory_id.png",
        fields: {
          signatoryName: { value: "Joseph Rao", confidence: 0.99 },
          designation: { value: "Office admin", confidence: 0.99 },
          forBusiness: { value: "Green Leaf Legal Associates", confidence: 0.99 },
          idType: { value: "Authorised Signatory ID", confidence: 0.99 },
          idNumber: { value: "SYN-ID-393148", confidence: 0.99 },
          validTill: { value: "2027-09-18", confidence: 0.99 }
        }
      },
      address_proof: {
        present: true,
        filename: "K08_address_proof.png",
        fields: {
          issuer: { value: "Electricity Bill (Fictional utility)", confidence: 0.99 },
          consumerNo: { value: "2568472785", confidence: 0.99 },
          billedTo: { value: "Green Leaf Legal Associates", confidence: 0.98 },
          address: { value: "Shop/Unit 238, Ring Road, Vadodara, Gujarat - 348176", confidence: 0.97 },
          pincode: { value: "348176", confidence: 0.98 },
          billDate: { value: "2026-05-26", confidence: 0.98 },
          amountDue: { value: "33859", confidence: 0.98 }
        }
      }
    }
  },
  K09: {
    applicantId: "K09",
    tradeName: "Kaveri Insurance Advisors",
    documents: {
      gst_certificate: {
        present: true,
        filename: "K09_gst_certificate.png",
        fields: {
          gstin: { value: "37LDYXK0296F1ZB", confidence: 0.99 },
          legalName: { value: "Anita Kulkarni (Prop. Kaveri Insurance Advisors)", confidence: 0.99 },
          tradeName: { value: "Kaveri Insurance Advisors", confidence: 0.99 },
          constitution: { value: "Proprietorship", confidence: 0.99 },
          address: { value: "Shop/Unit 217, Civil Lines, Visakhapatnam, Andhra Pradesh - 405337", confidence: 0.98 },
          pincode: { value: "405337", confidence: 0.99 },
          registrationDate: { value: "2023-09-20", confidence: 0.99 },
          type: { value: "Regular", confidence: 0.99 }
        }
      },
      udyam_certificate: {
        present: true,
        filename: "K09_udyam_certificate.png",
        fields: {
          udyamNumber: { value: "UDYAM-AP-00-9751562", confidence: 0.98 },
          enterpriseName: { value: "Kaveri Insurance Advisors", confidence: 0.98 },
          majorActivity: { value: "Services", confidence: 0.98 },
          city: { value: "Visakhapatnam", confidence: 0.98 },
          state: { value: "Andhra Pradesh", confidence: 0.98 },
          registrationDate: { value: "2023-07-04", confidence: 0.98 }
        }
      },
      signatory_id: {
        present: true,
        filename: "K09_signatory_id.png",
        fields: {
          signatoryName: { value: "Anita Kulkarni", confidence: 0.99 },
          designation: { value: "Office admin", confidence: 0.99 },
          forBusiness: { value: "Kaveri Insurance Advisors", confidence: 0.99 },
          idType: { value: "Authorised Signatory ID", confidence: 0.99 },
          idNumber: { value: "SYN-ID-126040", confidence: 0.99 },
          validTill: { value: "2027-12-22", confidence: 0.99 }
        }
      },
      address_proof: {
        present: true,
        filename: "K09_address_proof.png",
        fields: {
          issuer: { value: "Electricity Bill (Fictional utility)", confidence: 0.99 },
          consumerNo: { value: "9375012581", confidence: 0.99 },
          billedTo: { value: "Kaveri Insurance Advisors", confidence: 0.98 },
          address: { value: "Shop/Unit 217, Civil Lines, Visakhapatnam, Andhra Pradesh - 405337", confidence: 0.97 },
          pincode: { value: "405337", confidence: 0.98 },
          billDate: { value: "2026-07-10", confidence: 0.98 },
          amountDue: { value: "28569", confidence: 0.98 }
        }
      }
    }
  },
  K10: {
    applicantId: "K10",
    tradeName: "Kaveri Stays LLP",
    documents: {
      gst_certificate: {
        present: true,
        filename: "K10_gst_certificate.png",
        fields: {
          gstin: { value: "27QHJXK0658U1ZL", confidence: 0.99 },
          legalName: { value: "Kaveri Stays LLP", confidence: 0.99 },
          tradeName: { value: "Kaveri Stays LLP", confidence: 0.99 },
          constitution: { value: "Limited Liability Partnership", confidence: 0.99 },
          address: { value: "Shop/Unit 21, Sector 14, Mumbai, Maharashtra - 570043", confidence: 0.98 },
          pincode: { value: "570043", confidence: 0.99 },
          registrationDate: { value: "2022-07-13", confidence: 0.99 },
          type: { value: "Regular", confidence: 0.99 }
        }
      },
      udyam_certificate: {
        present: true,
        filename: "K10_udyam_certificate.png",
        fields: {
          udyamNumber: { value: "UDYAM-MH-00-7183141", confidence: 0.98 },
          enterpriseName: { value: "Kaveri Stays LLP", confidence: 0.98 },
          majorActivity: { value: "Services", confidence: 0.98 },
          city: { value: "Mumbai", confidence: 0.98 },
          state: { value: "Maharashtra", confidence: 0.98 },
          registrationDate: { value: "2024-01-09", confidence: 0.98 }
        }
      },
      signatory_id: {
        present: true,
        filename: "K10_signatory_id.png",
        fields: {
          signatoryName: { value: "Nisha Arora", confidence: 0.99 },
          designation: { value: "Owner", confidence: 0.99 },
          forBusiness: { value: "Kaveri Stays LLP", confidence: 0.99 },
          idType: { value: "Authorised Signatory ID", confidence: 0.99 },
          idNumber: { value: "SYN-ID-247542", confidence: 0.99 },
          validTill: { value: "2029-06-01", confidence: 0.99 }
        }
      },
      address_proof: {
        present: true,
        filename: "K10_address_proof.png",
        fields: {
          issuer: { value: "Electricity Bill (Fictional utility)", confidence: 0.99 },
          consumerNo: { value: "6910330901", confidence: 0.99 },
          billedTo: { value: "Kaveri Stays LLP", confidence: 0.98 },
          address: { value: "Shop/Unit 21, Sector 14, Mumbai, Maharashtra - 570043", confidence: 0.97 },
          pincode: { value: "570043", confidence: 0.98 },
          billDate: { value: "2026-06-18", confidence: 0.98 },
          amountDue: { value: "23713", confidence: 0.98 }
        }
      }
    }
  },
  K11: {
    applicantId: "K11",
    tradeName: "Trinity Bake House Pvt Ltd",
    documents: {
      gst_certificate: {
        present: true,
        filename: "K11_gst_certificate.png",
        fields: {
          gstin: { value: "03KGZXT1320R1ZZ", confidence: 0.99 },
          legalName: { value: "Trinity Bake House Pvt Ltd", confidence: 0.99 },
          tradeName: { value: "Trinity Bake House Pvt Ltd", confidence: 0.99 },
          constitution: { value: "Private Limited Company", confidence: 0.99 },
          address: { value: "Shop/Unit 188, Industrial Area Phase 2, Ludhiana, Punjab - 541498", confidence: 0.98 },
          pincode: { value: "541498", confidence: 0.99 },
          registrationDate: { value: "2019-08-19", confidence: 0.99 },
          type: { value: "Regular", confidence: 0.99 }
        }
      },
      udyam_certificate: {
        present: true,
        filename: "K11_udyam_certificate.png",
        fields: {
          udyamNumber: { value: "UDYAM-PB-00-9719478", confidence: 0.98 },
          enterpriseName: { value: "Trinity Bake House Pvt Ltd", confidence: 0.98 },
          majorActivity: { value: "Services", confidence: 0.98 },
          city: { value: "Ludhiana", confidence: 0.98 },
          state: { value: "Punjab", confidence: 0.98 },
          registrationDate: { value: "2025-09-15", confidence: 0.98 }
        }
      },
      signatory_id: {
        present: true,
        filename: "K11_signatory_id.png",
        fields: {
          signatoryName: { value: "Vikram Pillai", confidence: 0.99 },
          designation: { value: "Owner", confidence: 0.99 },
          forBusiness: { value: "Trinity Bake House Pvt Ltd", confidence: 0.99 },
          idType: { value: "Authorised Signatory ID", confidence: 0.99 },
          idNumber: { value: "SYN-ID-440312", confidence: 0.99 },
          validTill: { value: "2028-12-23", confidence: 0.99 }
        }
      },
      address_proof: {
        present: true,
        filename: "K11_address_proof.png",
        fields: {
          issuer: { value: "Electricity Bill (Fictional utility)", confidence: 0.99 },
          consumerNo: { value: "2710511786", confidence: 0.99 },
          billedTo: { value: "Trinity Bake House Pvt Ltd", confidence: 0.98 },
          address: { value: "Shop/Unit 188, Industrial Area Phase 2, Ludhiana, Punjab - 541498", confidence: 0.97 },
          pincode: { value: "541498", confidence: 0.98 },
          // STALE address proof: 2025-10-31 is 257 days old from DEMO_TODAY (2026-07-15)
          billDate: { value: "2025-10-31", confidence: 0.98 },
          amountDue: { value: "2768", confidence: 0.98 }
        }
      }
    }
  },
  K12: {
    applicantId: "K12",
    tradeName: "Star Electronics",
    documents: {
      gst_certificate: {
        present: true,
        filename: "K12_gst_certificate.png",
        fields: {
          gstin: { value: "37NBLXS1145E1ZU", confidence: 0.99 },
          legalName: { value: "Pooja Agarwal (Prop. Star Electronics)", confidence: 0.99 },
          tradeName: { value: "Star Electronics", confidence: 0.99 },
          constitution: { value: "Proprietorship", confidence: 0.99 },
          address: { value: "Shop/Unit 216, Nehru Nagar, Visakhapatnam, Andhra Pradesh - 762071", confidence: 0.98 },
          pincode: { value: "762071", confidence: 0.99 },
          registrationDate: { value: "2017-01-08", confidence: 0.99 },
          type: { value: "Regular", confidence: 0.99 }
        }
      },
      udyam_certificate: {
        present: true,
        filename: "K12_udyam_certificate.png",
        fields: {
          udyamNumber: { value: "UDYAM-AP-00-5186772", confidence: 0.98 },
          enterpriseName: { value: "Star Electronics", confidence: 0.98 },
          majorActivity: { value: "Services", confidence: 0.98 },
          city: { value: "Visakhapatnam", confidence: 0.98 },
          state: { value: "Andhra Pradesh", confidence: 0.98 },
          registrationDate: { value: "2024-02-03", confidence: 0.98 }
        }
      },
      signatory_id: {
        present: true,
        filename: "K12_signatory_id.png",
        fields: {
          signatoryName: { value: "Pooja Agarwal", confidence: 0.99 },
          designation: { value: "Owner", confidence: 0.99 },
          forBusiness: { value: "Star Electronics", confidence: 0.99 },
          idType: { value: "Authorised Signatory ID", confidence: 0.99 },
          idNumber: { value: "SYN-ID-365512", confidence: 0.99 },
          validTill: { value: "2029-03-03", confidence: 0.99 }
        }
      },
      address_proof: {
        present: true,
        filename: "K12_address_proof.png",
        fields: {
          issuer: { value: "Electricity Bill (Fictional utility)", confidence: 0.99 },
          consumerNo: { value: "6982457282", confidence: 0.99 },
          billedTo: { value: "Star Electronics", confidence: 0.98 },
          address: { value: "Shop/Unit 216, Nehru Nagar, Visakhapatnam, Andhra Pradesh - 762071", confidence: 0.97 },
          pincode: { value: "762071", confidence: 0.98 },
          billDate: { value: "2026-07-06", confidence: 0.98 },
          amountDue: { value: "25639", confidence: 0.98 }
        }
      }
    }
  }
};

const targetPath = path.join(process.cwd(), "src", "server", "data", "kyc_extracted.json");
fs.writeFileSync(targetPath, JSON.stringify(extractedData, null, 2), "utf8");
console.log("Successfully wrote kyc_extracted.json to:", targetPath);
