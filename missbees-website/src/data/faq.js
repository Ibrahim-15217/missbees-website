import restaurant from "./restaurant";
import { deliveryArea } from "./delivery";
import { menuPrice } from "../order-api";

const faqs = [
  {
    q: "Where is Missbees located?",
    a: restaurant.address ? `The restaurant address is ${restaurant.address}. See Contact for more details.` : "Food delivery covers Maiduguri. The branch address will be published once confirmed.",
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
    a: "When pickup is available, choose it in the food checkout and request a collection date and time. Wait for staff to confirm before coming. Otherwise, ask the team through the Contact page.",
  },
  {
    q: "Do you deliver?",
    a: `We deliver anywhere in ${deliveryArea.name} for a flat ${menuPrice(deliveryArea.fee)} per order. Pay when your order is delivered.`,
  },
  {
    q: "Are any of your dishes vegetarian?",
    a: "Some dishes can be prepared vegetarian. Let us know and we will do our best to accommodate your dietary needs.",
  },
];

export default faqs;
