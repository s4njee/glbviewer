# Lighting fixture

`test-gradient.exr` is an original 16×8 synthetic gradient used to exercise the OpenEXR decoder. It contains no external artwork.

```sh
magick -size 16x8 gradient:'#af652f-#354c92' -colorspace RGB \
  -define exr:color-type=RGB -compress Zip test-gradient.exr
```
