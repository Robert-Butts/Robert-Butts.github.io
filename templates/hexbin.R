# Hexbin Map
# Question: Where did volunteers in this sample spot the most monarch butterflies?
# Put this script and hexbin.csv in the same folder, then in RStudio choose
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

df <- read_csv("hexbin.csv", show_col_types = FALSE)

# Hexagons must all cover the same amount of ground, so first switch from degrees to
# meters. 32123 is the code for a projection made for Ohio. Look up the code for your place.
state  <- ohio |> st_transform(32123) |> st_union()
points <- df |> st_as_sf(coords = c("lon", "lat"), crs = 4326) |> st_transform(32123)

# Lay a sheet of hexagons over the state, ten miles from side to side,
# then count the points that land in each one
ten_miles <- 10 * 1609.34
hexes <- st_make_grid(state, cellsize = ten_miles, square = FALSE) |>
  st_as_sf() |>
  st_filter(state) |>
  rename(geometry = x)
hexes$sightings <- lengths(st_intersects(hexes, points))

p <- ggplot() +
  geom_sf(data = filter(hexes, sightings == 0), fill = "#1B212B", color = "#161B23", linewidth = 0.6) +
  geom_sf(data = filter(hexes, sightings > 0), aes(fill = sightings), color = "#161B23", linewidth = 0.6) +
  geom_sf(data = state, fill = NA, color = "#8B97A7", linewidth = 0.35) +
  # The square root spreads out the low counts, so a few busy hexagons do not hide the rest
  scale_fill_gradientn(colors = c("#26351F", "#5F7F33", "#C1E069", "#F6FFD2"), trans = "sqrt",
                       breaks = c(1, 10, 25, 50), name = "Sightings") +
  guides(fill = guide_colorbar(barheight = unit(6, "cm"))) +
  labs(caption = "Each hexagon is ten miles across. The darkest had no sightings. Sample values.") +
  theme_gallery() +
  theme(panel.grid = element_blank(), axis.text = element_blank(),
        plot.caption = element_text(color = ink, hjust = 0))

p <- p + theme(legend.position = "right", legend.title = element_text(color = ink, size = 12))

ggsave("hexbin.png", p, width = 9, height = 6, dpi = 200)
p
