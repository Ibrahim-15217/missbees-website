export const eventTypes = ["Wedding", "Birthday", "Corporate Event", "Private Event", "Other"];

export const states = [
  "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno",
  "Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu", "Federal Capital Territory",
  "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi", "Kogi", "Kwara", "Lagos",
  "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers", "Sokoto",
  "Taraba", "Yobe", "Zamfara",
];

export const selectionGroups = [
  { name: "food", label: "Food", categories: ["Rice", "Starters", "Main Courses", "Pasta", "Soups", "Desserts"] },
  { name: "proteins", label: "Proteins", categories: ["Grills"] },
  { name: "drinks", label: "Drinks", categories: ["Drinks"] },
];

export function nigeriaToday() {
  // Nigeria uses UTC+1 year-round.
  return new Date(Date.now() + 3600000).toISOString().slice(0, 10);
}

export const minimumDepositRate = 60;
export const quoteItemDescriptionLimit = 250;
