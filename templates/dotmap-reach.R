# Dot Map, with reach
# Question: Which parts of this sample state are more than ten miles from a book-sharing box?
# Put this script and dotmap.csv in the same folder, then in RStudio choose
# Session > Set Working Directory > To Source File Location.
# Also needs: sf, maps. Run install.packages(c("sf", "maps")) once.

library(tidyverse)
library(sf)

# ---- Gallery look: dark background, soft gray text ----
font <- "IBM Plex Sans"   # use "sans" if IBM Plex Sans is not installed
ink  <- "#8B97A7"

theme_gallery <- function() {
  theme_minimal(base_size = 16, base_family = font) +
    theme(
      plot.background  = element_rect(fill = "#161B23", color = NA),
      panel.grid       = element_line(color = "#222A34"),
      panel.grid.minor = element_blank(),
      text             = element_text(color = ink),
      axis.text        = element_text(color = ink),
      legend.position  = "top",
      legend.title     = element_blank(),
      plot.margin      = margin(24, 28, 18, 18)
    )
}

# Ohio's county outlines come with the maps package, so there is nothing to download
ohio <- st_as_sf(maps::map("county", "ohio", plot = FALSE, fill = TRUE)) |>
  mutate(county = str_to_title(str_remove(ID, "ohio,")))

df <- read_csv("dotmap.csv", show_col_types = FALSE)

# Distances need a map projection measured in meters, not degrees.
# 32123 is the code for one made for Ohio. Look up the code for your own state or country.
state <- ohio |> st_transform(32123) |> st_union()
boxes <- df |> st_as_sf(coords = c("lon", "lat"), crs = 4326) |> st_transform(32123)

# Draw a ten-mile circle around every box, join them into one shape, and trim it to the state
ten_miles <- 10 * 1609.34
reach <- boxes |> st_buffer(ten_miles) |> st_union() |> st_intersection(state)
share <- as.numeric(st_area(reach) / st_area(state))

p <- ggplot() +
  geom_sf(data = state, fill = "#2B1F2A", color = "#3A4656", linewidth = 0.5) +
  geom_sf(data = reach, fill = "#31402A", color = "#C1E069", linewidth = 0.35) +
  geom_sf(data = boxes, size = 1.1, color = "#C1E069") +
  labs(caption = paste0("Green is within ten miles of a box: ", round(100 * share), "% of the land. Sample values.")) +
  theme_gallery() +
  theme(panel.grid = element_blank(), axis.text = element_blank(),
        plot.caption = element_text(color = ink, hjust = 0))

ggsave("dotmap-reach.png", p, width = 9, height = 6, dpi = 200)
p
