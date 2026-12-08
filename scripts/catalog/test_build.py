"""Small adapter fixtures catch unit, missing-value and deduplication errors."""
import unittest
from build import usda_food, menu_food, numeric


class Adapters(unittest.TestCase):
    def test_missing_is_not_zero(self):
        self.assertIsNone(numeric(None))
        self.assertIsNone(numeric(""))
        self.assertIsNone(numeric("100-200"))
        self.assertIsNone(numeric(True))
        self.assertEqual(numeric("0"), 0)

    def test_branded_ml_is_not_grams(self):
        food = usda_food({"fdcId": 1, "description": "Milk", "servingSize": 240, "servingSizeUnit": "ml", "foodNutrients": [{"nutrient": {"id": 1008}, "amount": 50}]}, "branded")
        self.assertEqual(food["unit"], "ml")
        self.assertEqual(food["per"], 100)
        self.assertEqual(food["servings"][0]["amount"], 240)
        self.assertIsNone(food["protein"])

    def test_menu_servings_and_stable_id(self):
        row = {"Restaurant": "Chain", "Menu_Item_ID": "42", "Item_Name": "Bowl", "Year": "2018", "Calories": "400", "Calories_text": "400-800"}
        food = menu_food(row)
        self.assertEqual(food["per"], 1)
        self.assertEqual(food["unit"], "serving")
        self.assertIsNone(food["protein"])
        self.assertEqual(menu_food({**row, "Year": "2010", "Item_Name": "Old bowl", "Customizable_Build_ID": "123"})["id"], food["id"])


if __name__ == "__main__":
    unittest.main()
