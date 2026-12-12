export interface SchoolInfo {
  sl: number;
  name: string;
  udiseCode: string;
}

export const GP_SCHOOLS: SchoolInfo[] = [
  { sl: 1, name: 'SOALUK MAHASIN PRY.', udiseCode: '19120401005' },
  { sl: 2, name: 'SOALUK FULBAGAN PRY', udiseCode: '19120400502' },
  { sl: 3, name: 'SOALUK DHANKPARA PRY', udiseCode: '19120400703' },
  { sl: 4, name: 'NORTH BAIKUNTHAPUR J.B', udiseCode: '19120401103' },
  { sl: 5, name: 'MARKUNDA MUNDESWARI PRY.', udiseCode: '19120400803' },
  { sl: 6, name: 'SOALUK MOLLAPARA NAZRUL PRY.', udiseCode: '19120401004' },
  { sl: 7, name: 'BAIKUNTHAPUR NO-II PRY.', udiseCode: '19120401502' },
  { sl: 8, name: 'SOALUK DOLTALA SSK', udiseCode: '19120400105' },
  { sl: 9, name: 'SAHAPUR PRY.', udiseCode: '19120400101' },
  { sl: 10, name: 'BAKHARPUR SOALUK PRY', udiseCode: '19120400602' },
  { sl: 11, name: 'KAKSANA VIVEKANANDA PRY.', udiseCode: '19120400903' },
  { sl: 12, name: 'MARKUNDA JUNIOR BASIC SCHOOL', udiseCode: '19120400805' },
  { sl: 13, name: 'SOALUK AZAD PRIMARY', udiseCode: '19120401006' },
  { sl: 14, name: 'BAIKUNTHAPUR PRY', udiseCode: '19120401403' },
  { sl: 15, name: 'BAIKUNTHAPUR SASHABHUSAN PRY', udiseCode: '19120401503' },
  { sl: 16, name: 'BHANGAMORA N.G. PRY.', udiseCode: '19120400301' },
  { sl: 17, name: 'BHANGAMORA PRY', udiseCode: '19120400407' },
];

export function findSchoolByName(name: string): SchoolInfo | undefined {
  const normalized = name.trim().toLowerCase();
  return GP_SCHOOLS.find((school) => school.name.toLowerCase() === normalized);
}

export function findSchoolByUdise(udiseCode: string): SchoolInfo | undefined {
  const normalized = udiseCode.trim();
  return GP_SCHOOLS.find((school) => school.udiseCode === normalized);
}
