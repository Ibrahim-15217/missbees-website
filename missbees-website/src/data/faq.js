import restaurant from "./restaurant";

const faqs = [
  {
    q: "Where is Missbees located?",
    a: restaurant.address ? `The restaurant address is ${restaurant.address}. See Contact for more details.` : "Food delivery serves supported areas of Maiduguri. The branch address will be published once confirmed.",
  },
  {
    q: "What are your opening hours?",
    a: restaurant.openingHoursConfirmed ? "See the opening hours on the Home page. Hours may change on public holidays." : "The branch’s final opening hours are awaiting confirmation. The schedule shown on Home is an example.",
  },
  {
    q: "Do you offer catering for events?",
    a: "Yes. We cater for weddings, birthdays, corporate events and private parties across Nigeria. Use the Catering page to request a standard or custom quote.",
  },
  {
    q: "Can I place an order for takeaway?",
    a: "Use the Contact page to ask the team about takeaway and collection arrangements.",
  },
  {
    q: "Do you deliver?",
    a: "Food delivery is limited to supported areas of Maiduguri and is paid in person. Use Order for Delivery on the Menu page to check available areas.",
  },
  {
    q: "Are any of your dishes vegetarian?",
    a: "Some dishes can be prepared vegetarian. Let us know and we will do our best to accommodate your dietary needs.",
  },
];

export default faqs;
