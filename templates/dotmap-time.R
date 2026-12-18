# Dot Map, through time
# Question: How did the book-sharing boxes in this sample spread?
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

# One small map per year. Each map keeps every box opened so far,
# and lights up the ones that are new since the map before it.
years <- c(2020, 2022, 2024, 2026)
steps <- map_dfr(years, \(y) df |>
  filter(opened <= y) |>
  mutate(panel = y, new = opened > y - 2))

p <- ggplot() +
  geom_sf(data = st_union(ohio), fill = "#1E2530", color = "#3A4656", linewidth = 0.4) +
  geom_point(data = filter(steps, !new), aes(x = lon, y = lat), size = 1, color = "#6F7F45") +
  geom_point(data = filter(steps, new), aes(x = lon, y = lat), size = 1.4, color = "#DDF58E") +
  facet_wrap(~panel, nrow = 2) +
  labs(x = NULL, y = NULL,
       caption = "Bright dots are new. Dim dots were already there. Sample values.") +
  theme_gallery() +
  theme(panel.grid = element_blank(), axis.text = element_blank(),
        plot.caption = element_text(color = ink, hjust = 0))

p <- p + theme(strip.text = element_text(color = "#E8EDF4", size = 15, family = font),
               panel.spacing.x = unit(1.2, "cm"))

ggsave("dotmap-time.png", p, width = 9, height = 6, dpi = 200)
p
