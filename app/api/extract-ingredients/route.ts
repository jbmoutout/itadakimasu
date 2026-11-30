import { NextResponse } from "next/server";
import { prisma } from "../../lib/prisma";
import { syncIngredientSeasons } from "@/lib/seasons/link";
import { getUserId } from "@/lib/auth";
import { extractRecipeIngredients } from "@/lib/import/extract";

export async function POST(request: Request) {
  const encoder = new TextEncoder();
  const stream = new TransformStream();
  const writer = stream.writable.getWriter();

  const sendLog = async (log: string) => {
    await writer.write(encoder.encode(JSON.stringify({ log }) + "\n"));
  };

  const extractIngredients = async () => {
    try {
      const { recipeId } = await request.json();

      await sendLog("Fetching recipe from database...");
      const recipe = await prisma.recipe.findFirst({
        where: { id: recipeId, userId: getUserId(request) },
      });

      if (!recipe) {
        await sendLog("Error: Recipe not found");
        throw new Error("Recipe not found");
      }

      await sendLog("Reading the recipe page...");
      const { ingredients, source } = await extractRecipeIngredients(recipe);
      if (source === "none") {
        await sendLog("Error: Couldn't read the recipe page (blocked or unavailable)");
        throw new Error("Recipe page unavailable");
      }
      await sendLog(
        source === "claude"
          ? `Found ${ingredients.length} ingredients with Claude (no structured data on the page)`
          : `Found ${ingredients.length} ingredients in the page's recipe data`
      );

      await sendLog("Storing ingredients in database...");
      for (const ing of ingredients) {
        try {
          // Find or create ingredient
          const ingredient = await prisma.ingredient.upsert({
            where: { name: ing.name },
            create: { name: ing.name },
            update: {},
          });
          await syncIngredientSeasons(prisma, ingredient);

          // Create or update recipe-ingredient relationship
          await prisma.recipeIngredient.upsert({
            where: {
              recipeId_ingredientId: {
                recipeId: recipe.id,
                ingredientId: ingredient.id,
              },
            },
            create: {
              recipeId: recipe.id,
              ingredientId: ingredient.id,
              quantity: ing.quantity,
              unit: ing.unit,
            },
            update: {
              quantity: ing.quantity,
              unit: ing.unit,
            },
          });
        } catch (error) {
          console.error("Error processing ingredient:", ing, error);
          await sendLog(
            `Error processing ingredient ${ing.name}: ${
              error instanceof Error ? error.message : "Unknown error"
            }`
          );
        }
      }

      await sendLog("Ingredients extraction completed!");
      await writer.write(
        encoder.encode(JSON.stringify({ ingredients }) + "\n")
      );
    } catch (error) {
      console.error("Error extracting ingredients:", error);
      await sendLog(
        `Error: ${error instanceof Error ? error.message : "Unknown error"}`
      );
    } finally {
      await writer.close();
      await prisma.$disconnect();
    }
  };

  extractIngredients();

  return new NextResponse(stream.readable, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
