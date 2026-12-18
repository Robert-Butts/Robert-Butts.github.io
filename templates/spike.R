# Spike Map
# Question: How many packages arrive in each county on an average day?
# Put this script and spike.csv in the same folder, then in RStudio choose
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

df <- read_csv("spike.csv", show_col_types = FALSE)

# Each spike stands at a point inside its county
points  <- st_geometry(ohio) |> st_transform(32123) |> st_point_on_surface() |>
  st_transform(4326) |> st_coordinates()
centers <- tibble(county = ohio$county, lon = points[, "X"], lat = points[, "Y"])

# A spike is a thin triangle with three corners: left foot, tip, right foot.
# Only its height changes, so a spike twice as tall means twice as many packages.
tallest <- 1.3    # height of the tallest spike, in degrees of latitude
foot    <- 0.06   # half the width of every spike

spikes <- centers |>
  inner_join(df, by = "county") |>
  arrange(desc(lat)) |>                       # draw north to south, so nearer spikes sit in front
  mutate(county = fct_inorder(county), height = packages / max(packages) * tallest) |>
  reframe(x = c(lon - foot, lon, lon + foot), y = c(lat, lat + height, lat),
          .by = c(county, packages))

# The key uses the same scale: three spikes with their values
key <- tibble(packages = c(25000, 75000, 150000), x0 = c(-79.9, -79.4, -78.9)) |>
  mutate(height = packages / max(df$packages) * tallest)

p <- ggplot() +
  geom_sf(data = ohio, fill = "#1E2530", color = "#2E3845", linewidth = 0.3) +
  geom_polygon(data = spikes, aes(x = x, y = y, group = county),
               fill = "#C1E069", color = "#C1E069", alpha = 0.45, linewidth = 0.4) +
  geom_polygon(data = reframe(key, x = c(x0 - foot, x0, x0 + foot), y = 39.6 + c(0, height, 0), .by = packages),
               aes(x = x, y = y, group = packages),
               fill = "#C1E069", color = "#C1E069", alpha = 0.45, linewidth = 0.4) +
  geom_text(data = key, aes(x = x0, y = 39.45, label = paste0(packages / 1000, "K")),
            color = ink, family = font, size = 4) +
  annotate("text", x = -79.4, y = 39.2, label = "Packages per day", color = ink, family = font, size = 4) +
  coord_sf(xlim = c(-84.9, -78.4), clip = "off") +
  labs(x = NULL, y = NULL, caption = "A taller spike means more packages. Sample values.") +
  theme_gallery() +
  theme(panel.grid = element_blank(), axis.text = element_blank(),
        plot.caption = element_text(color = ink, hjust = 0))

ggsave("spike.png", p, width = 9, height = 6, dpi = 200)
p
