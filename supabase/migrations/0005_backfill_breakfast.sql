update recipes set dish_type = 'breakfast'
  where dish_type = 'main' and slots = array['breakfast']::meal_slot[];
