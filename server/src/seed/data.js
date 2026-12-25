// Invented clinics, doctors and patients. The phone numbers can't be dialled.
export const DEMO_EMAIL = 'desk@neemtree.example';
export const DEMO_PASSWORD = 'neem-tree';

export const CLINICS = [
  {
    email: DEMO_EMAIL,
    clinic: { name: 'Neem Tree Clinic', slug: 'neem-tree', kind: 'Family', address: '12 Temple Road, above the pharmacy', area: 'Kakkanad', city: 'Kochi', phone: '0484 000 0101' },
    doctors: [
      { name: 'Dr. Leela Thomas', photo: 'doctor-leela', speciality: 'Family doctor', room: '1', startsAt: '09:30', usualMinutes: 7, dailyLimit: 60, line: { seen: 11, waiting: 8 } },
      { name: 'Dr. Imran Qureshi', photo: 'doctor-imran', speciality: 'Child specialist', room: '2', startsAt: '10:00', usualMinutes: 10, dailyLimit: 40, line: { seen: 5, waiting: 4 } },
      { name: 'Dr. Sunita Rao', photo: 'doctor-sunita', speciality: 'Skin doctor', room: '3', startsAt: '17:00', usualMinutes: 8, dailyLimit: 30 },
    ],
  },
  {
    email: 'desk@molarstreet.example',
    clinic: { name: 'Molar Street Dental', slug: 'molar-street', kind: 'Dental', address: '4 Lake View Lane', area: 'Edappally', city: 'Kochi', phone: '0484 000 0102' },
    doctors: [{ name: 'Dr. George Kurian', photo: 'doctor-george', speciality: 'Dentist', room: '1', startsAt: '10:00', usualMinutes: 20, dailyLimit: 20, line: { seen: 4, waiting: 2 } }],
  },
  {
    email: 'desk@firefly.example',
    clinic: { name: 'Firefly Eye Clinic', slug: 'firefly-eye', kind: 'Eye', address: '88 Station Road', area: 'Aluva', city: 'Kochi', phone: '0484 000 0103' },
    doctors: [
      { name: 'Dr. Nandini Pillai', photo: 'doctor-nandini', speciality: 'Eye doctor', room: 'A', startsAt: '09:00', usualMinutes: 6, dailyLimit: 80, line: { seen: 19, waiting: 13 } },
      { name: 'Dr. Yusuf Ali', photo: 'doctor-yusuf', speciality: 'Eye surgeon', room: 'B', startsAt: '16:00', usualMinutes: 12, dailyLimit: 25 },
    ],
  },
];

export const PATIENTS = [
  'Asha Varghese', 'Rahim Khan', 'Priyanka Das', 'Mathew Philip', 'Savitri Amma', 'Joel George', 'Fathima Beevi', 'Anand Kumar',
  'Lakshmi Menon', 'Rohit Shetty', 'Mary Jacob', 'Suresh Babu', 'Zara Sheikh', 'Gopalan Nair', 'Tessa John', 'Vikram Joshi',
  'Ammini Kutty', 'Deepak Raj', 'Nora Simon', 'Haridas P', 'Kavya Suresh', 'Biju Antony', 'Reena Paul', 'Salim Ahmed',
  'Usha Devi', 'Kiran Bose', 'Annie Thomas', 'Ramesh Pai', 'Diya Krishnan', 'Paulose C', 'Meenu Raj', 'Faisal Ali', 'Omana Pillai',
];
