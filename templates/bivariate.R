# Bivariate Choropleth
# Question: Where do slow internet and a long drive to the library overlap?
# Put this script and bivariate.csv in the same folder, then in RStudio choose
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

df <- read_csv("bivariate.csv", show_col_types = FALSE)

# Split each measure into three equal groups of counties: 1 = low, 2 = middle, 3 = high.
# Together they make nine pairs, such as "3-1" for slow internet but a short drive.
df <- df |>
  mutate(x = ntile(no_internet, 3), y = ntile(drive_minutes, 3), pair = paste(x, y, sep = "-"))

# One color gets stronger to the right, the other going up, and they mix where both are high
colors <- c("1-1" = "#2C3542", "2-1" = "#2F6F86", "3-1" = "#2FB0CF",
            "1-2" = "#7A4560", "2-2" = "#7C7596", "3-2" = "#83B4DC",
            "1-3" = "#D9568B", "2-3" = "#DD8FC0", "3-3" = "#F4E3FF")

map_df <- ohio |> left_join(df, by = "county")

main <- ggplot(map_df) +
  geom_sf(aes(fill = pair), color = "#161B23", linewidth = 0.4) +
  scale_fill_manual(values = colors, guide = "none") +
  coord_sf(xlim = c(-84.9, -77.9), expand = FALSE) +   # leaves room for the key on the right
  labs(caption = "Counties are split into three equal groups on each measure. Sample values.") +
  theme_gallery() +
  theme(panel.grid = element_blank(), axis.text = element_blank(),
        plot.caption = element_text(color = ink, hjust = 0))

# The key is its own small chart: a three by three grid of the same nine colors
key <- expand_grid(x = 1:3, y = 1:3) |>
  ggplot(aes(x = x, y = y, fill = paste(x, y, sep = "-"))) +
  geom_tile(color = "#161B23", linewidth = 1) +
  scale_fill_manual(values = colors, guide = "none") +
  labs(x = "More homes without\nfast internet \u2192", y = "Longer drive\nto a library \u2192") +
  coord_fixed() +
  theme_void(base_family = font) +
  theme(axis.title.x = element_text(color = ink, size = 12, margin = margin(t = 6)),
        axis.title.y = element_text(color = ink, size = 12, angle = 90, margin = margin(r = 6)))

p <- main + annotation_custom(ggplotGrob(key), xmin = -80.1, xmax = -77.95, ymin = 39.3, ymax = 41.2)

ggsave("bivariate.png", p, width = 9, height = 6, dpi = 200)
p
